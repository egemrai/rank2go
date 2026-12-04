import { Request, RequestHandler, Response } from "express";
import bcrypt from "bcrypt";
import createHttpError from "http-errors";
import { ClientSession, Types } from "mongoose";
import UserModel from "../models/user";
import AccountTokenModel, { ACCOUNT_TOKEN_PURPOSES, AccountTokenPurpose } from "../models/accountToken";
import { AccountUser, accountResponse, accountUserQuery, enqueueAccountMail, enqueueResetRequest, ensureEmailAvailable, invalidateAccountActions, issueAccountAction } from "../services/accountActions";
import { hashAccountToken, isAccountToken } from "../utils/accountTokens";
import { parseEmail, privateRateKey, validateCurrentPassword, validateNewPassword } from "../utils/accountValidation";
import { consumeRateLimit } from "../utils/rateLimit";
import { clearSessionCookie } from "../middleWare/accountSecurity";
import { io, userSocketMap } from "../server";

const invalidLink = () => createHttpError(400, "This link is invalid, expired, or has already been used. Request a new link.");

function requireUserId(req: Request) {
    if (!req.session.userId) throw createHttpError(401, "Please sign in to continue.");
    return req.session.userId;
}

function assertSessionVersion(req: Request, user: AccountUser | null) {
    if (!user || (req.session.authVersion ?? 0) !== (user.authVersion ?? 0)) {
        throw createHttpError(401, "Your session has expired. Please sign in again.");
    }
}

async function limitAccount(userId: Types.ObjectId, action: string, max = 5) {
    const result = await consumeRateLimit(`rl:account:${action}:user:${userId}`, max, 15 * 60);
    if (!result.allowed) throw createHttpError(429, "Too many attempts. Please try again later.");
}

async function mailCooldown(userId: Types.ObjectId, action: string) {
    const result = await consumeRateLimit(`rl:account:${action}:cooldown:${userId}`, 1, 60);
    if (!result.allowed) throw createHttpError(429, `Please wait ${result.retryAfter} seconds before requesting another email.`);
}

export function notifyAccountUpdated(userId: string) {
    for (const id of userSocketMap.get(userId) ?? []) io.to(id).emit("accountUpdated");
}

async function revokeSessions(userId: string, req: Request, res: Response) {
    // authVersion invalidates all persisted sessions even if disconnect fails.
    for (const id of [...(userSocketMap.get(userId) ?? [])]) {
        const socket = io.of("/").sockets.get(id);
        socket?.emit("accountSecurityChanged");
        socket?.disconnect(true);
    }
    if (req.session.userId?.toString() === userId) {
        await new Promise<void>((resolve, reject) => req.session.destroy(error => error ? reject(error) : resolve()));
        clearSessionCookie(res);
    }
}

export const getAccount: RequestHandler = async (req, res, next) => {
    try {
        const user = await accountUserQuery(requireUserId(req));
        if (!user) throw createHttpError(401, "Please sign in to continue.");
        res.setHeader("Cache-Control", "no-store");
        res.json(accountResponse(user));
    } catch (error) { next(error); }
};

export const requestVerification: RequestHandler = async (req, res, next) => {
    try {
        const id = requireUserId(req);
        await limitAccount(id, "verify-email");
        const current = await accountUserQuery(id);
        if (!current) throw createHttpError(401, "Please sign in to continue.");
        if (current.emailVerifiedAt) { res.json({ message: "Your email is already verified." }); return; }
        await mailCooldown(id, "verify-email");
        await UserModel.db.transaction(async session => {
            const user = await accountUserQuery(id).session(session);
            assertSessionVersion(req, user);
            if (user && !user.emailVerifiedAt) await issueAccountAction(user, "verify-email", session);
        });
        res.status(202).json({ message: "A verification email has been queued. Please check your inbox." });
    } catch (error) { next(error); }
};

export const forgotPassword: RequestHandler = async (req, res, next) => {
    try {
        const address = parseEmail(req.body?.email);
        const result = await consumeRateLimit(`rl:account:reset:email:${privateRateKey(address.key)}`, 3, 60 * 60);
        // Always enqueue the same opaque job, even when account throttling
        // suppresses delivery; no account lookup occurs in this HTTP request.
        if (result.allowed) await enqueueResetRequest(address.email);
        res.status(202).json({ message: "If an eligible account exists for this email, a password reset link will be sent. Please check your inbox." });
    } catch (error) { next(error); }
};

export const requestEmailChange: RequestHandler = async (req, res, next) => {
    try {
        const id = requireUserId(req);
        await limitAccount(id, "change-email");
        const address = parseEmail(req.body?.newEmail);
        const confirmation = parseEmail(req.body?.confirmEmail);
        if (address.email !== confirmation.email) throw createHttpError(400, "Email addresses do not match.");
        const password = req.body?.currentPassword;
        validateCurrentPassword(password);
        const current = await accountUserQuery(id);
        if (!current || !await bcrypt.compare(password, current.password)) throw createHttpError(400, "Current password is incorrect.");
        if (parseEmail(current.email).key === address.key) throw createHttpError(400, "Enter a different email address.");
        await mailCooldown(id, "change-email");
        await UserModel.db.transaction(async session => {
            const user = await accountUserQuery(id).session(session);
            assertSessionVersion(req, user);
            if (!user || user.password !== current.password || user.email !== current.email) throw createHttpError(409, "Your account changed. Please try again.");
            await ensureEmailAvailable(address.key, session, user._id);
            await AccountTokenModel.deleteMany({ userId: id, purpose: "change-email-new" }).session(session);
            await issueAccountAction(user, "change-email-old", session, address);
        });
        res.status(202).json({ message: "Approve the change using the link sent to your current email. We will then send a verification link to your new address." });
    } catch (error) { next(error); }
};

export const changePassword: RequestHandler = async (req, res, next) => {
    try {
        const id = requireUserId(req);
        await limitAccount(id, "change-password");
        const { currentPassword, newPassword, confirmPassword } = req.body ?? {};
        validateCurrentPassword(currentPassword);
        validateNewPassword(newPassword);
        if (newPassword !== confirmPassword) throw createHttpError(400, "Passwords do not match.");
        const current = await accountUserQuery(id);
        if (!current || !await bcrypt.compare(currentPassword, current.password)) throw createHttpError(400, "Current password is incorrect.");
        if (await bcrypt.compare(newPassword, current.password)) throw createHttpError(400, "Choose a different password.");
        const hash = await bcrypt.hash(newPassword, 12);
        await UserModel.db.transaction(async session => {
            const user = await accountUserQuery(id).session(session);
            assertSessionVersion(req, user);
            if (!user || user.password !== current.password) throw createHttpError(409, "Your account changed. Please sign in again.");
            user.password = hash;
            user.authVersion = (user.authVersion ?? 0) + 1;
            user.credentialsChangedAt = new Date();
            await user.save({ session });
            await invalidateAccountActions(user._id, session);
            await enqueueAccountMail({ to: user.email, subject: "Your Rank2Go password changed", text: "Your Rank2Go password was changed. All sessions have been signed out. If this was not you, reset your password immediately and contact support." }, session);
        });
        await revokeSessions(id.toString(), req, res);
        res.json({ message: "Password changed. Please sign in again.", requiresLogin: true });
    } catch (error) { next(error); }
};

async function consumeAction(token: string, purpose: AccountTokenPurpose, session: ClientSession) {
    const action = await AccountTokenModel.findOneAndDelete({
        tokenHash: hashAccountToken(token), purpose, expiresAt: { $gt: new Date() },
    }, { session });
    if (!action) throw invalidLink();
    const user = await accountUserQuery(action.userId).session(session);
    if (!user || user.email !== action.email || (user.authVersion ?? 0) !== action.authVersion) throw invalidLink();
    return { action, user };
}

export const actionDetails: RequestHandler = async (req, res, next) => {
    try {
        const { token, purpose } = req.body ?? {};
        if (!isAccountToken(token) || !ACCOUNT_TOKEN_PURPOSES.includes(purpose)) throw invalidLink();
        const action = await AccountTokenModel.findOne({
            tokenHash: hashAccountToken(token), purpose, expiresAt: { $gt: new Date() },
        });
        const user = action ? await accountUserQuery(action.userId) : null;
        if (!action || !user || user.email !== action.email || (user.authVersion ?? 0) !== action.authVersion) throw invalidLink();
        res.json({ purpose: action.purpose, newEmail: action.newEmail ?? null });
    } catch (error) { next(error); }
};

export const completeAction: RequestHandler = async (req, res, next) => {
    try {
        const { token, purpose, newPassword, confirmPassword } = req.body ?? {};
        if (!isAccountToken(token) || !ACCOUNT_TOKEN_PURPOSES.includes(purpose)) throw invalidLink();
        // Validate proof before spending CPU on bcrypt. Consumption and account
        // mutation still happen together in the transaction below.
        if (!await AccountTokenModel.exists({ tokenHash: hashAccountToken(token), purpose, expiresAt: { $gt: new Date() } })) throw invalidLink();
        let hash: string | undefined;
        if (purpose === "reset-password") {
            validateNewPassword(newPassword);
            if (newPassword !== confirmPassword) throw createHttpError(400, "Passwords do not match.");
            hash = await bcrypt.hash(newPassword, 12);
        }
        const result = await UserModel.db.transaction(async session => {
            const { action, user } = await consumeAction(token, purpose, session);
            if (purpose === "verify-email") {
                user.emailVerifiedAt = new Date();
                await user.save({ session });
                return { userId: user._id.toString(), message: "Your email is verified.", requiresLogin: false };
            }
            if (purpose === "change-email-old") {
                if (!action.newEmail || !action.newEmailKey) throw invalidLink();
                await ensureEmailAvailable(action.newEmailKey, session, user._id);
                await issueAccountAction(user, "change-email-new", session, { email: action.newEmail, key: action.newEmailKey });
                return { userId: user._id.toString(), message: "Current email approved. Check your new email for the final verification link.", requiresLogin: false };
            }
            if (purpose === "change-email-new") {
                if (!action.newEmail || !action.newEmailKey) throw invalidLink();
                await ensureEmailAvailable(action.newEmailKey, session, user._id);
                const previousEmail = user.email;
                user.email = action.newEmail;
                user.emailKey = action.newEmailKey;
                user.emailVerifiedAt = new Date();
                user.authVersion = (user.authVersion ?? 0) + 1;
                user.credentialsChangedAt = new Date();
                await user.save({ session });
                await invalidateAccountActions(user._id, session);
                await enqueueAccountMail({ to: previousEmail, subject: "Your Rank2Go email changed", text: "Your Rank2Go email address was changed after both addresses approved the request. All sessions have been signed out. If this was not you, contact support immediately." }, session);
                return { userId: user._id.toString(), message: "Email changed and verified. Please sign in again.", requiresLogin: true };
            }
            user.password = hash!;
            user.authVersion = (user.authVersion ?? 0) + 1;
            user.credentialsChangedAt = new Date();
            await user.save({ session });
            await invalidateAccountActions(user._id, session);
            await enqueueAccountMail({ to: user.email, subject: "Your Rank2Go password was reset", text: "Your Rank2Go password was reset. All sessions have been signed out. If this was not you, contact support immediately." }, session);
            return { userId: user._id.toString(), message: "Password reset. Please sign in with your new password.", requiresLogin: true };
        });
        if (!result) throw invalidLink();
        if (result.requiresLogin) await revokeSessions(result.userId, req, res);
        else notifyAccountUpdated(result.userId);
        // No account identity or email is returned by public token endpoints.
        res.json({ message: result.message, requiresLogin: result.requiresLogin });
    } catch (error) {
        if (error && typeof error === "object" && "code" in error && error.code === 11000) {
            next(createHttpError(409, "This email address is unavailable. Start a new email change request."));
        } else next(error);
    }
};
