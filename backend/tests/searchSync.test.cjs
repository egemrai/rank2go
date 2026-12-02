const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Types } = require('mongoose');
function stub(path, exports) {
    const id = require.resolve(path);
    require.cache[id] = { id, filename: id, loaded: true, exports };
}
stub('../src/utils/validateEnv.ts', { __esModule: true, default: { ELASTICSEARCH_URL: 'http://localhost:9200' } });
const id = new Types.ObjectId();
const doc = { _id: id, sellerId: { _id: new Types.ObjectId(), username: 'seller' }, stock: 4 };
let storedOffer = doc, failIndex = false, indexGate, indexCalls = 0, deleteCalls = 0;
const client = {
    indices: { exists: async () => true },
    index: async request => { indexCalls++; assert.equal(request.document.sellerUsername, 'seller'); if (indexGate) await indexGate; if (failIndex) throw Error('injected ES failure'); },
    delete: async () => { deleteCalls++; },
};
stub('../src/elasticSearch/client.ts', { elasticSearchClient: client });
const query = { populate() { return this; }, lean() { return this; }, exec: async () => storedOffer };
stub('../src/utils/offerModelMap.ts', { __esModule: true, default: { LolAccount: { findById: () => query } } });
const SearchSync = require('../src/models/searchSync.ts').default;
const { markOfferForSearchSync, flushOneSearchSync, synchronizeOffer } = require('../src/jobs/searchSync.ts');
const { processOfferJob } = require('../src/jobs/processOfferJob.ts');
const { indexJustOneOffer } = require('../src/elasticSearch/offer/indexDoc.ts');
let event;
const match = filter => event && Object.entries(filter).every(([key, value]) => {
    if (value && typeof value === 'object' && '$lte' in value) return event[key] <= value.$lte;
    return String(event[key]) === String(value);
});
function apply(update) {
    if (update.$set) Object.assign(event, update.$set);
    for (const key of Object.keys(update.$unset || {})) delete event[key];
    for (const [key, count] of Object.entries(update.$inc || {})) event[key] += count;
}
SearchSync.findOneAndUpdate = (filter, update) => ({ lean() { return this; }, exec: async () => {
    if (!match(filter)) return null;
    apply(update); return { ...event };
} });
SearchSync.updateOne = (filter, update) => ({ exec: async () => { if (match(filter)) apply(update); return { modifiedCount: 1 }; } });
SearchSync.deleteOne = filter => ({ exec: async () => { if (match(filter)) { event = undefined; return { deletedCount: 1 }; } return { deletedCount: 0 }; } });
const pendingEvent = () => ({ _id: id, serviceName: 'LolAccount', revision: 'original', attempts: 0, nextAttemptAt: new Date(0), lockedUntil: new Date(0) });

test('search synchronization and durable retry behavior', async t => {
    await t.test('legacy jobs await Elasticsearch completion and expose rejection', async () => {
        let release; indexGate = new Promise(resolve => release = resolve);
        let complete = false;
        const work = processOfferJob({ name: 'editOfferForES', data: { offerId: String(id), offerServiceName: 'LolAccount' } }).then(() => complete = true);
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(complete, false);
        release(); await work; indexGate = undefined;
        failIndex = true;
        await assert.rejects(indexJustOneOffer(doc), /injected ES failure/);
        await assert.rejects(processOfferJob({ name: 'createOfferForES', data: { offerId: String(id), offerServiceName: 'LolAccount' } }));
        failIndex = false;
    });
    await t.test('invalid jobs and prototype model keys cannot execute', async () => {
        await assert.rejects(synchronizeOffer(String(id), '__proto__'));
        await assert.rejects(processOfferJob({ name: 'unknown', data: { offerId: String(id) } }));
        await assert.rejects(processOfferJob({ name: 'deleteOfferForES', data: { offerId: { $ne: null } } }));
    });
    await t.test('deleted MongoDB offers are removed from the index', async () => {
        storedOffer = null;
        const before = deleteCalls;
        await synchronizeOffer(String(id), 'LolAccount');
        assert.equal(deleteCalls, before + 1);
        storedOffer = doc;
    });
    await t.test('successful durable task is acknowledged after indexing', async () => {
        event = pendingEvent();
        assert.equal(await flushOneSearchSync(), true);
        assert.equal(event, undefined);
        assert.equal(await flushOneSearchSync(), false);
    });
    await t.test('failure retains the task with backoff and releases the lease', async () => {
        event = pendingEvent(); failIndex = true;
        const previousError = console.error; console.error = () => {};
        try { await flushOneSearchSync(); } finally { console.error = previousError; failIndex = false; }
        assert.equal(event.attempts, 1);
        assert.ok(event.nextAttemptAt > new Date());
        assert.equal(event.lockedUntil.getTime(), 0);
        assert.equal(event.lockToken, undefined);
    });
    await t.test('newer revision survives an older in-flight task', async () => {
        event = pendingEvent();
        let release; indexGate = new Promise(resolve => release = resolve);
        const work = flushOneSearchSync();
        await new Promise(resolve => setImmediate(resolve));
        event.revision = 'newer'; event.nextAttemptAt = new Date(0);
        release(); await work; indexGate = undefined;
        assert.equal(event.revision, 'newer');
        assert.equal(event.lockedUntil.getTime(), 0);
        await flushOneSearchSync();
        assert.equal(event, undefined);
    });
    await t.test('lease prevents concurrent processors claiming the same offer', async () => {
        event = pendingEvent();
        let release; indexGate = new Promise(resolve => release = resolve);
        const first = flushOneSearchSync();
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(await flushOneSearchSync(), false);
        release(); await first; indexGate = undefined;
    });
    await t.test('outbox mutation receives the same MongoDB transaction session', async () => {
        const original = SearchSync.updateOne;
        const session = { transaction: 'test-session' };
        let args;
        SearchSync.updateOne = (...values) => { args = values; return { exec: async () => ({}) }; };
        try { await markOfferForSearchSync(id, 'LolAccount', session); } finally { SearchSync.updateOne = original; }
        assert.equal(args[2].session, session);
        assert.equal(args[2].upsert, true);
        assert.equal(args[1].$set.serviceName, 'LolAccount');
        assert.ok(args[1].$set.revision);
        assert.ok(indexCalls > 0);
    });
    await t.test('offer create/edit/delete commit a matching durable task and propagate rollback', async () => {
        const Offer = require('../src/models/offers/lol.ts').LolAccountModel;
        const map = require('../src/utils/offerModelMap.ts').default;
        const originalModel = map.LolAccount;
        map.LolAccount = Offer;
        const controller = require('../src/controllers/createEditOffersC.ts');
        const originalTransaction = Offer.db.transaction;
        const originalSave = Offer.prototype.save, originalDelete = Offer.prototype.deleteOne;
        const originalFind = Offer.findById, originalSync = SearchSync.updateOne;
        const records = new Map(), tasks = [];
        const owner = new Types.ObjectId();
        let activeSession, failSync = false;
        Offer.db.transaction = async callback => {
            const before = new Map(records), count = tasks.length;
            activeSession = { transaction: true };
            try { return await callback(activeSession); }
            catch (error) { records.clear(); for (const [key, value] of before) records.set(key, value); tasks.length = count; throw error; }
        };
        Offer.prototype.save = async function(options) {
            assert.equal(options.session, activeSession);
            records.set(String(this._id), this.toObject()); return this;
        };
        Offer.prototype.deleteOne = async function(options) {
            assert.equal(options.session, activeSession); records.delete(String(this._id));
        };
        Offer.findById = key => ({ session(value) { assert.equal(value, activeSession); return this; }, exec: async () => records.has(String(key)) ? new Offer(records.get(String(key))) : null });
        SearchSync.updateOne = (filter, update, options) => ({ exec: async () => {
            assert.equal(options.session, activeSession);
            if (failSync) throw Error('injected durable task failure');
            tasks.push({ id: String(filter._id), serviceName: update.$set.serviceName });
        } });
        const invoke = async (handler, body, query = {}) => {
            const result = {};
            const response = { status(code) { result.status = code; return this; }, json(value) { result.value = value; }, sendStatus(code) { result.status = code; } };
            await handler({ session: { userId: owner }, body, query }, response, error => result.error = error);
            return result;
        };
        const data = { categoryName: 'Lol', serviceName: 'Account', title: 'Account', description: 'Description', currency: 'USD', price: '10', stock: '2', server: 'EUW', rank: 'Gold', champions: '10', skins: '4', deliveryTime: '1' };
        try {
            const created = await invoke(controller.createOffer, data);
            assert.equal(created.status, 200);
            const key = String(created.value._id);
            assert.deepEqual(tasks[0], { id: key, serviceName: 'LolAccount' });
            const edited = await invoke(controller.editOffer, { credentials: { ...data, price: '20', stock: '3' }, editIdData: { _id: key } });
            assert.equal(edited.status, 200); assert.equal(records.get(key).price, 20);
            const invalid = await invoke(controller.editOffer, { credentials: { ...data, stock: -1 }, editIdData: { _id: key } });
            assert.equal(invalid.error.status, 400); assert.equal(records.get(key).stock, 3);
            failSync = true;
            const failed = await invoke(controller.editOffer, { credentials: { ...data, price: '99' }, editIdData: { _id: key } });
            assert.match(failed.error.message, /durable task failure/); assert.equal(records.get(key).price, 20);
            const failedCreate = await invoke(controller.createOffer, data);
            assert.ok(failedCreate.error); assert.equal(records.size, 1);
            const failedDelete = await invoke(controller.deleteOffer, {}, { _id: key, serviceName: 'LolAccount' });
            assert.ok(failedDelete.error); assert.equal(records.size, 1);
            failSync = false;
            const removed = await invoke(controller.deleteOffer, {}, { _id: key, serviceName: 'LolAccount' });
            assert.equal(removed.status, 204); assert.equal(records.size, 0); assert.equal(tasks.length, 3);
        } finally {
            map.LolAccount = originalModel; Offer.db.transaction = originalTransaction;
            Offer.prototype.save = originalSave; Offer.prototype.deleteOne = originalDelete;
            Offer.findById = originalFind; SearchSync.updateOne = originalSync;
        }
    });
    await t.test('purchase stock, order and durable task share the transaction; notify after commit', async () => {
        const Offer = require('../src/models/offers/lol.ts').LolAccountModel;
        const Sold = require('../src/models/soldOffer.ts').default;
        const owner = new Types.ObjectId(), buyer = new Types.ObjectId();
        const notifications = [];
        stub('../src/server.ts', { userSocketMap: new Map([[String(owner), ['seller-socket']]]), io: { to: () => ({ emit: (...args) => notifications.push(args) }) } });
        const { createSoldOffer } = require('../src/controllers/offersC.ts');
        const original = { transaction: Offer.db.transaction, update: Offer.findOneAndUpdate, create: Sold.create, sync: SearchSync.updateOne };
        let stock = 1, orders = [], failSync = true, activeSession, committed = false, pending = Promise.resolve();
        Offer.db.transaction = callback => {
            const next = pending.then(async () => {
                const before = stock, count = orders.length;
                activeSession = { transaction: true }; committed = false;
                try { const result = await callback(activeSession); committed = true; return result; }
                catch (error) { stock = before; orders.length = count; throw error; }
            });
            pending = next.catch(() => undefined); return next;
        };
        Offer.findOneAndUpdate = async (filter, update, options) => {
            assert.equal(options.session, activeSession);
            if (stock < filter.stock.$gte) return null;
            stock += update.$inc.stock;
            return new Offer({ _id: id, categoryName: 'Lol', sellerId: owner, title: 'Account', description: 'Description', currency: 'USD', price: 10, stock, server: 'EUW', rank: 'Gold', champions: 10, skins: 4, deliveryTime: 1 });
        };
        Sold.create = async (documents, options) => {
            assert.equal(options.session, activeSession);
            assert.equal(notifications.length, 0);
            const created = documents.map(data => new Sold(data)); orders.push(...created); return created;
        };
        SearchSync.updateOne = (filter, update, options) => ({ exec: async () => {
            assert.equal(options.session, activeSession);
            if (failSync) throw Error('injected outbox failure');
        } });
        const invoke = async () => {
            const result = {};
            const response = { status(code) { result.status = code; return this; }, json(value) { assert.equal(committed, true); result.value = value; } };
            await createSoldOffer({ session: { userId: buyer }, body: { _id: String(id), serviceName: 'LolAccount', buyAmount: 1 } }, response, error => result.error = error);
            return result;
        };
        try {
            const failed = await invoke();
            assert.ok(failed.error); assert.equal(stock, 1); assert.equal(orders.length, 0); assert.equal(notifications.length, 0);
            failSync = false;
            const results = await Promise.all([invoke(), invoke()]);
            assert.equal(results.filter(result => result.status === 200).length, 1);
            assert.equal(results.filter(result => result.error?.status === 409).length, 1);
            assert.equal(stock, 0); assert.equal(orders.length, 1); assert.equal(notifications.length, 1);
        } finally {
            Offer.db.transaction = original.transaction; Offer.findOneAndUpdate = original.update;
            Sold.create = original.create; SearchSync.updateOne = original.sync;
        }
    });

});
