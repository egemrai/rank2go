/* eslint-disable @typescript-eslint/no-explicit-any */
import { elasticSearchClient } from "../client";
import { LolModel } from "../../models/offers/lol";
import { ValorantModel } from "../../models/offers/valorant";
import { ensureListingsIndex } from "./ensureIndex";

function searchDocument(doc: any) {
    if (!doc?._id || !doc.sellerId?._id) throw new Error("Invalid search document");
    const { _id, sellerId, ...fields } = doc;
    return { id: _id.toString(), document: {
        ...fields, sellerId: sellerId._id.toString(), sellerUsername: sellerId.username,
    } };
}

export async function indexJustOneOffer(doc: any) {
    const { id, document } = searchDocument(doc);
    // Let failures reject so BullMQ/outbox retries can observe them.
    await elasticSearchClient.index({ index: "offers", id, document }, { requestTimeout: 15_000 });
}

export async function getOfferDocs() {
    const documents = await Promise.all([LolModel, ValorantModel].map(model =>
        model.find().populate({ path: "sellerId", model: "User", select: "_id username" }).lean().exec(),
    ));
    return documents.flat().filter(doc => doc.sellerId);
}

export async function indexOffers() {
    const docs = await getOfferDocs();
    await ensureListingsIndex();
    for (let offset = 0; offset < docs.length; offset += 500) {
        const body = docs.slice(offset, offset + 500).flatMap(doc => {
            const { id, document } = searchDocument(doc);
            return [{ index: { _index: "offers", _id: id } }, document];
        });
        const result = await elasticSearchClient.bulk({ body });
        if (result.errors) throw new Error("Some offers could not be indexed");
    }
    return { count: docs.length };
}
