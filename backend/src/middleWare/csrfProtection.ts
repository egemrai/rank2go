import { RequestHandler } from "express";
import createHttpError from "http-errors";
import { trustedOrigins } from "../utils/trustedOrigins";

const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);

export const csrfProtection: RequestHandler = (req, res, next) => {
    if (safeMethods.has(req.method)) {
        next();
        return;
    }

    let sourceOrigin = req.get("Origin");

    // Only fall back to Referer when Origin is absent, not when it is untrusted.
    if (sourceOrigin === undefined) {
        const referer = req.get("Referer");

        if (referer) {
            try {
                sourceOrigin = new URL(referer).origin;
            } catch {
                next(createHttpError(403, "Untrusted request origin"));
                return;
            }
        }
    }

    if (!sourceOrigin || !trustedOrigins.has(sourceOrigin)) {
        next(createHttpError(403, "Untrusted request origin"));
        return;
    }

    next();
};
