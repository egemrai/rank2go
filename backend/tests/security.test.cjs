const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const session = require('express-session');
const http = require('node:http');
const { once } = require('node:events');
const { io: connect } = require('../../frontend/node_modules/socket.io-client');
const mongoose = require('mongoose');
const User = require('../src/models/user.ts').default;
const SearchSync = require('../src/models/searchSync.ts').default;
function stub(path, exports) { const id = require.resolve(path); require.cache[id] = { id, filename: id, loaded: true, exports }; }
const env = { PORT: 0, NODE_ENV: 'development', FRONTEND_SITE_URL: 'https://market.example', BACKEND_SITE_URL: 'https://api.market.example', ELASTICSEARCH_URL: 'http://localhost:9200', MONGO_CONNECTION_STRING: 'mongodb://unused.invalid/test' };
stub('../src/utils/validateEnv.ts', { __esModule: true, default: env });
const counters = new Map();
let redisFailure = false;
stub('../src/redis/client.ts', { connectRedis: async () => {}, redisClient: { eval: async (script, options) => {
    if (redisFailure) throw Error('injected Redis failure');
    assert.ok(script.includes("redis.call('INCR'"));
    assert.ok(script.includes("redis.call('PEXPIRE'"));
    const key = options.keys[0];
    const count = (counters.get(key) || 0) + 1; counters.set(key, count);
    return [count, Number(options.arguments[0])];
} } });
const store = new session.MemoryStore();
const middleware = session({ secret: 'local-security-test-only', resave: false, saveUninitialized: false, store });
const app = express(); app.use(express.json()); app.use(middleware);
stub('../src/app.ts', { __esModule: true, default: app, Session: middleware });
const intervalCallbacks = [];
const originalInterval = global.setInterval;
global.setInterval = (callback, delay, ...args) => {
    if (delay === 30000 && callback.toString().includes('checkingSession')) intervalCallbacks.push(callback);
    return originalInterval(callback, delay, ...args);
};
const originalCreate = http.createServer;
let server;
http.createServer = (...args) => { server = originalCreate(...args); return server; };
mongoose.connect = async () => mongoose;
SearchSync.init = async () => {};
const presence = new Map();
User.updateOne = (filter, update) => ({ exec: async () => { presence.set(String(filter._id), update.$set); } });
User.updateMany = () => ({ exec: async () => ({}) });
const originalLog = console.log; console.log = () => {};
const { io, userSocketMap } = require('../src/server.ts');
http.createServer = originalCreate;
const users = require('../src/controllers/usersC.ts');
const offers = require('../src/controllers/offersC.ts');
const limiter = require('../src/middleWare/rateLimitDefault.ts').default;
const { requireAdmin } = require('../src/middleWare/requireAdmin.ts');
const { csrfProtection } = require('../src/middleWare/csrfProtection.ts');
function request(overrides = {}) { return { session: {}, body: {}, query: {}, path: '/api/offers', ip: '203.0.113.4', ...overrides }; }
async function invoke(handler, req) {
    const result = { headers: {}, nextCalls: 0 };
    const res = { setHeader: (k, v) => result.headers[k] = v, status(code) { result.status = code; return this; }, json(body) { result.body = body; }, sendStatus(code) { result.status = code; } };
    await handler(req, res, error => { result.nextCalls++; result.error = error; });
    return result;
}
const clients = [];

test('security regression checks', { timeout: 15000 }, async t => {
    try {
        await t.test('rate limit thresholds and identity exemptions removed', async () => {
            counters.clear();
            const requests = await Promise.all(Array.from({ length: 102 }, () => invoke(limiter, request())));
            assert.equal(requests.filter(r => r.status === 429).length, 2);
            assert.equal(requests[100].headers['Retry-After'], 60);
            const chat = await Promise.all(Array.from({ length: 11 }, () => invoke(limiter, request({ path: '/api/chat/sendMessage' }))));
            assert.equal(chat[10].status, 429);
            counters.clear();
            const local = await Promise.all(Array.from({ length: 101 }, () => invoke(limiter, request({ ip: '::1', session: { userId: '677c7f02b25caa6e2121b516' } }))));
            assert.equal(local[100].status, 429);
        });
        await t.test('Redis failure is forwarded as 503; auth returns only one result', async () => {
            redisFailure = true;
            assert.equal((await invoke(limiter, request())).error.status, 503);
            assert.equal((await invoke(users.loginRateLimit, request())).error.status, 503);
            redisFailure = false; counters.clear();
            for (let i = 0; i < 5; i++) assert.equal((await invoke(users.loginRateLimit, request())).nextCalls, 1);
            const limited = await invoke(users.loginRateLimit, request());
            assert.equal(limited.status, 429); assert.equal(limited.nextCalls, 0);
        });
        await t.test('invalid login/signup data rejected before database access', async () => {
            const original = User.findOne;
            User.findOne = () => { throw Error('Database should not be queried'); };
            try {
                for (const body of [undefined, null, {}, { username: { $ne: null }, password: 'x' }, { username: 'u', password: [] }, { username: 'u', password: 'x'.repeat(73) }]) {
                    assert.equal((await invoke(users.login, request({ body }))).error.status, 400);
                }
                assert.equal((await invoke(users.SignUp, request({ body: { username: 'u', email: { $ne: null }, password: 'x' } }))).error.status, 400);
            } finally { User.findOne = original; }
        });
        await t.test('private order endpoints require login and validate nested bodies', async () => {
            for (const fn of [offers.fetchSoldOffers, offers.fetchBoughtOffers, offers.setSeenAllTrue, offers.setSoldOfferCredentials, offers.editSoldOfferRating]) {
                assert.equal((await invoke(fn, request())).error.status, 401);
            }
            for (const fn of [offers.setSoldOfferCredentials, offers.editSoldOfferRating]) {
                assert.equal((await invoke(fn, request({ body: undefined, session: { userId: new mongoose.Types.ObjectId() } }))).error.status, 400);
            }
        });
        await t.test('admin protection denies anonymous/normal users', async () => {
            assert.equal((await invoke(requireAdmin, request())).error.status, 401);
            const original = User.findById;
            let role = 'user';
            User.findById = () => ({ select() { return this; }, lean() { return this; }, exec: async () => ({ role }) });
            try {
                assert.equal((await invoke(requireAdmin, request({ session: { userId: 'user' } }))).error.status, 403);
                role = 'admin'; assert.equal((await invoke(requireAdmin, request({ session: { userId: 'admin' } }))).nextCalls, 1);
            } finally { User.findById = original; }
        });
        await t.test('HTTP origin control does not accept null or referer bypass', async () => {
            for (const headers of [{}, { Origin: 'null' }, { Origin: 'https://evil.example', Referer: env.FRONTEND_SITE_URL }, { Referer: 'https://market.example.evil.example/' }]) {
                const result = await invoke(csrfProtection, request({ method: 'POST', get: key => headers[key] }));
                assert.equal(result.error.status, 403);
            }
            assert.equal((await invoke(csrfProtection, request({ method: 'POST', get: key => key === 'Origin' ? env.FRONTEND_SITE_URL : undefined }))).nextCalls, 1);
        });
        await t.test('malformed search input reaches Express error handling instead of an unhandled rejection', async () => {
            stub('../src/logger.ts', { __esModule: true, default: { info() {}, debug() {}, trace() {} } });
            const search = require('../src/controllers/elasticSearchC.ts');
            const { parseSearchFilter, validateSearchQuery } = require('../src/utils/searchValidation.ts');
            for (const filter of ['{', 'null', '[]', '{"searchInput":{}}', '{"price":{"min":{}}}']) {
                const result = await invoke(search.getOffersViaElasticSearch, request({ query: { serviceName: 'LolAccount', filter } }));
                assert.equal(result.error.status, 400);
            }
            for (const query of [{ serviceName: '__proto__' }, { serviceName: 'LolAccount', page: '2501' }, { serviceName: 'LolAccount', sort: 'constructor' }]) {
                assert.equal((await invoke(search.getOffersViaElasticSearch, request({ query }))).error.status, 400);
            }
            assert.deepEqual(parseSearchFilter('{"price":{"min":"1","max":"10"},"searchInput":"A&B"}').price, { min: '1', max: '10' });
            assert.doesNotThrow(() => validateSearchQuery({ serviceName: 'LolAccount', sort: 'Newest', page: '1' }, false));
        });
        await t.test('actual WebSockets enforce origin, session, logout isolation and expiry', async () => {
            app.post('/seed', (req, res) => { req.session.userId = req.body.userId; res.json({ id: req.sessionID }); });
            app.post('/logout', users.logout);
            if (!server.listening) await once(server, 'listening');
            const base = `http://127.0.0.1:${server.address().port}`;
            const userId = '507f1f77bcf86cd799439011';
            const seed = async () => { const r = await fetch(base + '/seed', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ userId }) }); return { cookie: r.headers.get('set-cookie').split(';')[0], id: (await r.json()).id }; };
            const socket = (identity, origin = env.FRONTEND_SITE_URL, claimed = userId) => {
                const headers = identity ? { Cookie: identity.cookie } : {};
                if (origin !== null) headers.Origin = origin;
                const client = connect(base, { transports: ['websocket'], auth: { userId: claimed }, extraHeaders: headers, forceNew: true, autoConnect: false, reconnection: false });
                clients.push(client); return client;
            };
            const a = await seed(), b = await seed();
            for (const [identity, origin, claimed] of [[a, 'https://evil.example', userId], [a, null, userId], [a, 'null', userId], [a, env.FRONTEND_SITE_URL, 'forged'], [null, env.FRONTEND_SITE_URL, userId]]) {
                const client = socket(identity, origin, claimed); const denied = once(client, 'connect_error'); client.connect(); await denied; assert.equal(client.connected, false); client.disconnect();
            }
            const a1 = socket(a), a2 = socket(a), b1 = socket(b);
            for (const client of [a1, a2, b1]) { const ready = once(client, 'connect'); client.connect(); await ready; }
            assert.equal(userSocketMap.get(userId).length, 3);
            const d1 = once(a1, 'disconnect'), d2 = once(a2, 'disconnect');
            const response = await fetch(base + '/logout', { method: 'POST', headers: { Cookie: a.cookie } });
            assert.equal(response.status, 200); await response.text(); await Promise.all([d1, d2]);
            assert.match(response.headers.get('set-cookie'), /^connect.sid=;/);
            assert.equal(b1.connected, true); assert.equal(userSocketMap.get(userId).length, 1);
            await new Promise((resolve, reject) => store.destroy(b.id, error => error ? reject(error) : resolve()));
            const expired = once(b1, 'disconnect');
            for (const callback of intervalCallbacks) callback();
            await expired;
            await new Promise(resolve => setImmediate(resolve));
            assert.equal(userSocketMap.has(userId), false);
            assert.equal(presence.get(userId).online, false);
            const floodSession = await seed(), flooding = socket(floodSession);
            const floodReady = once(flooding, 'connect'); flooding.connect(); await floodReady;
            const limited = once(flooding, 'disconnect');
            for (let i = 0; i < 11; i++) flooding.emit('test', {});
            await limited;
            assert.equal(flooding.connected, false);
            counters.clear();
            const staleSession = await seed(), stale = socket(staleSession);
            const staleReady = once(stale, 'connect'); stale.connect(); await staleReady;
            await new Promise((resolve, reject) => store.destroy(staleSession.id, error => error ? reject(error) : resolve()));
            const rejectedEvent = once(stale, 'disconnect'); stale.emit('test', {}); await rejectedEvent;
            assert.equal(stale.connected, false);
        });
    } finally {
        console.log = originalLog; global.setInterval = originalInterval;
        for (const client of clients) client.disconnect();
        await new Promise(resolve => io.close(resolve));
        if (server.listening) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
    }
});
