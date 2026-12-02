import { randomUUID } from "crypto";
import { ClientSession, isObjectIdOrHexString, Types } from "mongoose";
import { errors } from "@elastic/elasticsearch";
import SearchSync from "../models/searchSync";
import offerModelMap from "../utils/offerModelMap";
import { elasticSearchClient } from "../elasticSearch/client";
import { indexJustOneOffer } from "../elasticSearch/offer/indexDoc";
import { ensureListingsIndex } from "../elasticSearch/offer/ensureIndex";

export async function markOfferForSearchSync(offerId: Types.ObjectId, serviceName: string, session: ClientSession) {
    await SearchSync.updateOne({ _id: offerId }, {
        $set: { serviceName, revision: randomUUID(), nextAttemptAt: new Date(), attempts: 0 },
        $setOnInsert: { lockedUntil: new Date(0) },
    }, { upsert: true, session }).exec();
}

export async function deleteSearchOffer(id: string) {
    try {
        await elasticSearchClient.delete({ index: "offers", id }, { requestTimeout: 15_000 });
    } catch (error) {
        if (!(error instanceof errors.ResponseError) || error.statusCode !== 404) throw error;
    }
}

export async function synchronizeOffer(id: string, serviceName: string) {
    if (!isObjectIdOrHexString(id) || !Object.prototype.hasOwnProperty.call(offerModelMap, serviceName)) {
        throw new Error("Invalid search synchronization job");
    }
    const offer = await offerModelMap[serviceName].findById(id)
        .populate({ path: "sellerId", model: "User", select: "_id username" }).lean().exec();
    if (!offer || Array.isArray(offer) || !offer.sellerId) {
        await deleteSearchOffer(id);
        return;
    }
    await ensureListingsIndex();
    await indexJustOneOffer(offer);
}

export async function flushOneSearchSync(): Promise<boolean> {
    const token = randomUUID();
    const now = new Date();
    const event = await SearchSync.findOneAndUpdate({
        nextAttemptAt: { $lte: now }, lockedUntil: { $lte: now },
    }, { $set: { lockedUntil: new Date(Date.now() + 5 * 60_000), lockToken: token } }, {
        new: true, sort: { nextAttemptAt: 1, _id: 1 },
    }).lean().exec();
    if (!event) return false;

    const owner = { _id: event._id, lockToken: token };
    const currentRevision = { ...owner, revision: event.revision };
    const heartbeat = setInterval(() => {
        void SearchSync.updateOne(owner, { $set: { lockedUntil: new Date(Date.now() + 5 * 60_000) } })
            .exec().catch(() => console.error("Search synchronization lease renewal failed"));
    }, 30_000);
    heartbeat.unref();
    try {
        await synchronizeOffer(event._id.toString(), event.serviceName);
        // An edit made during indexing must retain its newer pending revision.
        await SearchSync.deleteOne(currentRevision).exec();
    } catch {
        const attempts = event.attempts + 1;
        const delay = Math.min(30 * 60_000, 4000 * 2 ** Math.min(attempts - 1, 10));
        await SearchSync.updateOne(currentRevision, {
            $inc: { attempts: 1 }, $set: { nextAttemptAt: new Date(Date.now() + delay) },
        }).exec();
        console.error("Search synchronization failed; durable task retained", event._id.toString());
    } finally {
        clearInterval(heartbeat);
        await SearchSync.updateOne(owner, {
            $set: { lockedUntil: new Date(0) }, $unset: { lockToken: 1 },
        }).exec();
    }
    return true;
}
