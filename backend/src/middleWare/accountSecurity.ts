import { RequestHandler } from "express";
import createHttpError from "http-errors";
import UserModel from "../models/user";
import env from "../utils/validateEnv";
import { consumeRateLimit } from "../utils/rateLimit";

export function clearSessionCookie(res: Parameters<RequestHandler>[1]) {
    res.clearCookie("connect.sid", {
        path: "/", httpOnly: true, secure: env.NODE_ENV === "production",
        sameSite: env.NODE_ENV === "production" ? "none" : "lax",
    });
}

// Every authenticated HTTP request checks the account's current credential
// version, including routes that previously checked only session.userId.
export const validateAccountSession: RequestHandler = async (req, res, next) => {
    try {
        if (!req.session.userId) { next(); return; }
        const user = await UserModel.findById(req.session.userId)
            .select("+authVersion +emailVerifiedAt").lean();
        if (!user || (req.session.authVersion ?? 0) !== (user.authVersion ?? 0)) {
            await new Promise<void>((resolve, reject) => req.session.destroy(error => error ? reject(error) : resolve()));
            clearSessionCookie(res);
            throw createHttpError(401, "Your session has expired. Please sign in again.");
        }
        res.locals.accountUser = user;
        next();
    } catch (error) { next(error); }
};

export const requireVerifiedOperations: RequestHandler = (req, res, next) => {
    const safe = ["GET", "HEAD", "OPTIONS"].includes(req.method);
    const account = /^\/api\/account(?:\/|$)/i.test(req.path);
    const auth = /^\/api\/users\/(?:login|logout|signup)\/?$/i.test(req.path);
    if (req.session.userId && !res.locals.accountUser?.emailVerifiedAt && !safe && !account && !auth) {
        next(createHttpError(403, "Verify your email in Account > User settings before performing this action."));
        return;
    }
    next();
};

export const accountRateLimit: RequestHandler = async (req, res, next) => {
    try {
        const limit = req.path === "/forgot-password" ? 5 : 20;
        const result = await consumeRateLimit(`rl:account:${req.path}:ip:${req.ip}`, limit, 15 * 60);
        if (!result.allowed) {
            res.setHeader("Retry-After", result.retryAfter);
            throw createHttpError(429, "Too many attempts. Please try again later.");
        }
        res.setHeader("Cache-Control", "no-store");
        next();
    } catch (error) {
        next(error && typeof error === "object" && "status" in error ? error : createHttpError(503, "Account security temporarily unavailable."));
    }
};
