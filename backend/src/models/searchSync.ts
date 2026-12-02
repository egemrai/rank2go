import { model, Schema } from "mongoose";

// One durable pending synchronization per offer, committed with the offer mutation.
const schema = new Schema({
    _id: { type: Schema.Types.ObjectId, required: true },
    serviceName: { type: String, required: true },
    revision: { type: String, required: true },
    nextAttemptAt: { type: Date, required: true, index: true },
    attempts: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: () => new Date(0) },
    lockToken: { type: String },
}, { timestamps: true });

export default model("SearchSync", schema);
