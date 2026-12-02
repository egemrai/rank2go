import "dotenv/config";
import { Worker } from "bullmq";
import mongoose from "mongoose";
import { bullRedisConnection } from "../../redis/bullmq";
import env from "../../utils/validateEnv";
import "../../models";
import SearchSync from "../../models/searchSync";
import { flushOneSearchSync } from "../searchSync";
import { processOfferJob } from "../processOfferJob";

let worker: Worker | undefined;
let timer: NodeJS.Timeout | undefined;
let stopping = false;
let pending: Promise<unknown> = Promise.resolve();

// Legacy BullMQ jobs and durable MongoDB tasks must not race their ES writes.
function serialize<T>(task: () => Promise<T>): Promise<T> {
    const result = pending.then(task);
    pending = result.catch(() => undefined);
    return result;
}

async function poll() {
    try {
        for (let i = 0; i < 25 && !stopping; i++) {
            if (!await serialize(flushOneSearchSync)) break;
        }
    } catch {
        console.error("Search synchronization temporarily unavailable; pending tasks retained");
    } finally {
        if (!stopping) timer = setTimeout(() => void poll(), 1000);
    }
}

async function start() {
    await mongoose.connect(env.MONGO_CONNECTION_STRING);
    await SearchSync.init();
    if (stopping) { await mongoose.disconnect(); return; }
    worker = new Worker("offer-queue", job => serialize(() => processOfferJob(job)), {
        connection: bullRedisConnection, concurrency: 1,
    });
    worker.on("error", () => console.error("Offer queue connection error"));
    worker.on("failed", job => console.error("Offer job failed", job?.id, job?.name));
    void poll();
}

async function stop() {
    if (stopping) return;
    stopping = true;
    if (timer) clearTimeout(timer);
    await worker?.close();
    await pending;
    await mongoose.disconnect();
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => void stop().catch(() => { process.exitCode = 1; }));
}
void start().catch(async () => {
    console.error("Offer worker could not start");
    await stop();
    process.exitCode = 1;
});
