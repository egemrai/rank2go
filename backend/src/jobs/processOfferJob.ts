import { deleteSearchOffer, synchronizeOffer } from "./searchSync";
import { isObjectIdOrHexString } from "mongoose";

export async function processOfferJob(job: { name: string; data: { offerId?: unknown; offerServiceName?: unknown } }) {
    const { offerId, offerServiceName } = job.data;
    if (typeof offerId !== "string" || !isObjectIdOrHexString(offerId)) throw new Error("Invalid offer job ID");
    if (job.name === "deleteOfferForES") {
        await deleteSearchOffer(offerId);
        return;
    }
    if (!["createOfferForES", "editOfferForES"].includes(job.name) || typeof offerServiceName !== "string") {
        throw new Error("Invalid offer job");
    }
    await synchronizeOffer(offerId, offerServiceName);
}
