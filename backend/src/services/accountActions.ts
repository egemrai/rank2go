import { ClientSession, Types } from "mongoose";
import createHttpError from "http-errors";
import UserModel from "../models/user";
import AccountTokenModel, { AccountTokenPurpose } from "../models/accountToken";
import AccountMailModel from "../models/accountMail";
import { createAccountToken } from "../utils/accountTokens";
import { encryptMailPayload } from "../utils/accountMailCrypto";
import { parseEmail } from "../utils/accountValidation";
import env from "../utils/validateEnv";

export type AccountUser = InstanceType<typeof UserModel>;

export function accountUserQuery(id: Types.ObjectId | string) {
    return UserModel.findById(id).select("+email +emailKey +emailVerifiedAt +authVersion +password +credentialsChangedAt");
}

export function accountResponse(user: AccountUser) {
    return {
        _id: user._id, username: user.username, email: user.email,
        emailVerifiedAt: user.emailVerifiedAt ?? null,
        emailVerified: Boolean(user.emailVerifiedAt),
        online: user.online, lastOnline: user.lastOnline, role: user.role,
        writingTo: user.writingTo, createdAt: user.createdAt, updatedAt: user.updatedAt,
    };
}

export async function findEmailOwners(key: string, session?: ClientSession): Promise<Types.ObjectId[]> {
    const indexed = await UserModel.find({ emailKey: key }).select("_id").limit(2).session(session ?? null);
    // Existing accounts are not silently rewritten. Canonicalize legacy
    // candidates in memory, including Unicode/punycode domain equivalence.
    const local = key.slice(0, key.lastIndexOf("@"));
    const escaped = local.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const legacy = await UserModel.find({ emailKey: { $exists: false }, email: new RegExp(`^${escaped}@`, "i") })
        .select("+email").session(session ?? null);
    const ids = indexed.map(user => user._id);
    for (const user of legacy) {
        try { if (parseEmail(user.email).key === key) ids.push(user._id); }
        catch { /* Malformed legacy addresses cannot be used for recovery. */ }
        if (ids.length >= 2) break;
    }
    return ids;
}

export async function ensureEmailAvailable(key: string, session: ClientSession, exceptId?: Types.ObjectId) {
    const owners = await findEmailOwners(key, session);
    if (owners.some(id => !exceptId || !id.equals(exceptId))) {
        throw createHttpError(409, "This email address is unavailable.");
    }
}

export async function enqueueAccountMail(
    payload: { to: string; subject: string; text: string },
    session: ClientSession,
    action?: { _id: Types.ObjectId; tokenHash: string; expiresAt: Date },
) {
    const mail = new AccountMailModel({
        kind: "message", payload: encryptMailPayload(payload),
        actionId: action?._id, actionHash: action?.tokenHash,
        deliverBy: action?.expiresAt ?? new Date(Date.now() + 23 * 60 * 60_000),
        purgeAt: new Date(Date.now() + 2 * 24 * 60 * 60_000),
    });
    await mail.save({ session });
}

export async function enqueueResetRequest(email: string) {
    // The public endpoint follows the same durable path for registered and
    // unknown addresses; lookup and delivery happen outside the HTTP request.
    await AccountMailModel.create({
        kind: "reset-request", payload: encryptMailPayload({ email }),
        deliverBy: new Date(Date.now() + 15 * 60_000),
        purgeAt: new Date(Date.now() + 24 * 60 * 60_000),
    });
}

export async function issueAccountAction(
    user: AccountUser,
    purpose: AccountTokenPurpose,
    session: ClientSession,
    newAddress?: { email: string; key: string },
) {
    const generated = createAccountToken(purpose);
    const action = await AccountTokenModel.findOneAndUpdate({ userId: user._id, purpose }, {
        $set: {
            email: user.email, authVersion: user.authVersion ?? 0,
            tokenHash: generated.tokenHash, expiresAt: generated.expiresAt,
            newEmail: newAddress?.email, newEmailKey: newAddress?.key,
        },
    }, { session, upsert: true, new: true, runValidators: true }).select("+tokenHash");
    if (!action) throw new Error("Account action could not be created.");

    // Fragments are not sent in HTTP requests or Referer headers. Opening a
    // link only shows a page; a deliberate POST consumes the token.
    const url = new URL("/account/action", env.FRONTEND_SITE_URL);
    url.hash = new URLSearchParams({ purpose, token: generated.token }).toString();
    const labels: Record<AccountTokenPurpose, { subject: string; intro: string }> = {
        "verify-email": { subject: "Verify your Rank2Go email", intro: "Confirm your email address to use Rank2Go." },
        "reset-password": { subject: "Reset your Rank2Go password", intro: "A password reset was requested for your Rank2Go account." },
        "change-email-old": { subject: "Approve your Rank2Go email change", intro: `Approve changing your email address to ${newAddress?.email}. Your address will remain unchanged until the new address is verified.` },
        "change-email-new": { subject: "Verify your new Rank2Go email", intro: "Your current address approved this change. Confirm this new address to finish." },
    };
    await enqueueAccountMail({
        to: purpose === "change-email-new" ? newAddress!.email : user.email,
        subject: labels[purpose].subject,
        text: `${labels[purpose].intro}\n\n${url.toString()}\n\nThis link expires at ${generated.expiresAt.toISOString()} and can be used once.\nIf you did not request this, ignore this email.`,
    }, session, action);
}

export async function invalidateAccountActions(userId: Types.ObjectId, session: ClientSession) {
    await AccountTokenModel.deleteMany({ userId }).session(session);
}
