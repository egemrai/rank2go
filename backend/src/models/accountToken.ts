import { InferSchemaType, model, Schema } from "mongoose";

export const ACCOUNT_TOKEN_PURPOSES = [
    "verify-email", "reset-password", "change-email-old", "change-email-new",
] as const;
export type AccountTokenPurpose = typeof ACCOUNT_TOKEN_PURPOSES[number];

const schema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    purpose: { type: String, enum: ACCOUNT_TOKEN_PURPOSES, required: true },
    email: { type: String, required: true },
    newEmail: String,
    newEmailKey: String,
    authVersion: { type: Number, required: true },
    tokenHash: { type: String, required: true, select: false, match: /^[a-f0-9]{64}$/ },
    expiresAt: { type: Date, required: true },
}, { timestamps: true });

schema.index({ userId: 1, purpose: 1 }, { unique: true });
schema.index({ tokenHash: 1 }, { unique: true });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type AccountToken = InferSchemaType<typeof schema>;
export default model<AccountToken>("AccountToken", schema);
