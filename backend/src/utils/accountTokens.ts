import { createHash, randomBytes } from "node:crypto";
import type { AccountTokenPurpose } from "../models/accountToken";

const TTL: Record<AccountTokenPurpose, number> = {
    "verify-email": 24 * 60 * 60_000,
    "reset-password": 30 * 60_000,
    "change-email-old": 30 * 60_000,
    "change-email-new": 30 * 60_000,
};

export function isAccountToken(value: unknown): value is string {
    return typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
}

export function hashAccountToken(token: string): string {
    return createHash("sha256").update(token, "utf8").digest("hex");
}

export function createAccountToken(purpose: AccountTokenPurpose) {
    const token = randomBytes(32).toString("hex");
    return { token, tokenHash: hashAccountToken(token), expiresAt: new Date(Date.now() + TTL[purpose]) };
}
