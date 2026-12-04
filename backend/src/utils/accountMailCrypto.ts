import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import env from "./validateEnv";

function key() {
    if (!/^[a-f0-9]{64}$/i.test(env.ACCOUNT_MAIL_ENCRYPTION_KEY)) {
        throw new Error("ACCOUNT_MAIL_ENCRYPTION_KEY must contain 64 hexadecimal characters.");
    }
    return Buffer.from(env.ACCOUNT_MAIL_ENCRYPTION_KEY, "hex");
}

export function encryptMailPayload(payload: unknown): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key(), iv);
    cipher.setAAD(Buffer.from("rank2go-account-mail:v1"));
    const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64");
}

export function decryptMailPayload(payload: string): unknown {
    const bytes = Buffer.from(payload, "base64");
    const decipher = createDecipheriv("aes-256-gcm", key(), bytes.subarray(0, 12));
    decipher.setAAD(Buffer.from("rank2go-account-mail:v1"));
    decipher.setAuthTag(bytes.subarray(12, 28));
    return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8"));
}
