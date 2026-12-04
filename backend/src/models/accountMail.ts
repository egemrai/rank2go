import { InferSchemaType, model, Schema } from "mongoose";

// Secrets are encrypted at rest and removed after acceptance by Resend.
const schema = new Schema({
    kind: { type: String, enum: ["message", "reset-request"], required: true },
    payload: { type: String, required: true, select: false },
    actionId: { type: Schema.Types.ObjectId, ref: "AccountToken" },
    actionHash: { type: String, select: false },
    attempts: { type: Number, default: 0 },
    nextAttemptAt: { type: Date, default: Date.now },
    lockedUntil: { type: Date, default: () => new Date(0) },
    lockToken: String,
    sentAt: Date,
    cancelledAt: Date,
    errorCode: String,
    deliverBy: { type: Date, required: true },
    purgeAt: { type: Date, required: true },
}, { timestamps: true });

schema.index({ sentAt: 1, cancelledAt: 1, nextAttemptAt: 1, lockedUntil: 1 });
schema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

export type AccountMail = InferSchemaType<typeof schema>;
export default model<AccountMail>("AccountMail", schema);
