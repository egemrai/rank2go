import { randomUUID } from "node:crypto";
import AccountMailModel from "../models/accountMail";
import AccountTokenModel from "../models/accountToken";
import UserModel from "../models/user";
import { decryptMailPayload } from "../utils/accountMailCrypto";
import { parseEmail } from "../utils/accountValidation";
import { accountUserQuery, findEmailOwners, issueAccountAction } from "../services/accountActions";
import { sendEmail, EmailDeliveryError } from "../utils/sendEmail";
import { consumeRateLimit } from "../utils/rateLimit";

export async function flushOneAccountMail(): Promise<boolean> {
    const now = new Date();
    const lockToken = randomUUID();
    const job = await AccountMailModel.findOneAndUpdate({
        sentAt: null, cancelledAt: null, nextAttemptAt: { $lte: now },
        lockedUntil: { $lte: now },
    }, { $set: { lockedUntil: new Date(Date.now() + 90_000), lockToken } }, {
        new: true, sort: { nextAttemptAt: 1, _id: 1 },
    }).select("+payload +actionHash").lean();
    if (!job) return false;
    const owner = { _id: job._id, lockToken };
    try {
        if (job.deliverBy <= now) {
            await AccountMailModel.updateOne(owner, { $set: { cancelledAt: now, payload: "" } });
            return true;
        }
        const payload = decryptMailPayload(job.payload) as Record<string, unknown>;
        if (job.kind === "reset-request") {
            const address = parseEmail(payload.email);
            await UserModel.db.transaction(async session => {
                // Writing the claimed job makes a lost lease abort this transaction.
                const claimed = await AccountMailModel.updateOne(owner, { $set: { cancelledAt: new Date(), payload: "" } }, { session });
                if (!claimed.matchedCount) throw new Error("Mail lease lost.");
                const candidates = await findEmailOwners(address.key, session);
                if (candidates.length !== 1) return;
                const user = await accountUserQuery(candidates[0]).session(session);
                if (user && (!user.credentialsChangedAt || job.createdAt > user.credentialsChangedAt)) {
                    await issueAccountAction(user, "reset-password", session);
                }
            });
            return true;
        }
        if (job.actionId) {
            const action = await AccountTokenModel.findOne({
                _id: job.actionId, tokenHash: job.actionHash, expiresAt: { $gt: new Date() },
            });
            const user = action ? await accountUserQuery(action.userId) : null;
            if (!action || !user || user.email !== action.email || (user.authVersion ?? 0) !== action.authVersion) {
                await AccountMailModel.updateOne(owner, { $set: { cancelledAt: new Date(), payload: "" } });
                return true;
            }
        }
        if (typeof payload.to !== "string" || typeof payload.subject !== "string" || typeof payload.text !== "string") {
            throw new Error("Invalid mail payload.");
        }
        const rate = await consumeRateLimit("rl:account-mail:send", 5, 60);
        if (!rate.allowed) {
            await AccountMailModel.updateOne(owner, { $set: {
                lockedUntil: new Date(0), nextAttemptAt: new Date(Date.now() + rate.retryAfter * 1000),
            }, $unset: { lockToken: 1 } });
            return false;
        }
        await sendEmail({
            to: payload.to, subject: payload.subject, text: payload.text,
            idempotencyKey: `rank2go/account/${job._id}`,
        });
        await AccountMailModel.updateOne(owner, {
            $set: { sentAt: new Date(), payload: "", lockedUntil: new Date(0) },
            $unset: { lockToken: 1, errorCode: 1 },
        });
    } catch (error) {
        const attempts = job.attempts + 1;
        const provider = error instanceof EmailDeliveryError ? error : null;
        const permanent = provider?.providerStatus !== null && provider?.providerStatus !== undefined &&
            [400, 401, 403, 404, 409, 422].includes(provider.providerStatus);
        const delay = provider?.providerStatus === 429 ? 15 * 60_000 : Math.min(15 * 60_000, 5000 * 2 ** Math.min(attempts, 8));
        await AccountMailModel.updateOne(owner, {
            $set: {
                attempts, errorCode: provider?.providerCode ?? "mail_processing_failed",
                lockedUntil: new Date(0), nextAttemptAt: new Date(Date.now() + delay),
                ...(permanent || attempts >= 10 ? { cancelledAt: new Date(), payload: "" } : {}),
            }, $unset: { lockToken: 1 },
        });
        // Never log payloads, email addresses, tokens, or full provider errors.
        console.error("Account mail processing failed", { jobId: job._id.toString(), code: provider?.providerCode ?? "mail_processing_failed" });
    }
    return true;
}

export function startAccountMailWorker(): () => void {
    let stopped = false;
    let timer: NodeJS.Timeout | undefined;
    async function poll() {
        try {
            for (let i = 0; i < 10 && !stopped; i++) {
                if (!await flushOneAccountMail()) break;
            }
        } catch {
            console.error("Account mail queue temporarily unavailable; pending jobs retained.");
        } finally {
            if (!stopped) {
                timer = setTimeout(() => void poll(), 2000);
                timer.unref();
            }
        }
    }
    void poll();
    return () => { stopped = true; if (timer) clearTimeout(timer); };
}
