import { RequestHandler } from "express";
import createHttpError from "http-errors";
import { consumeRateLimit } from "../utils/rateLimit";

const rateLimitDefault: RequestHandler = async (req, res, next) => {
    try {
        const path = req.path.toLowerCase();
        const isChat = path === "/api/chat" || path.startsWith("/api/chat/");
        const identity = req.session.userId ? `user:${req.session.userId}` : `ip:${req.ip}`;
        const result = await consumeRateLimit(
            `rl:${isChat ? "chat" : "api"}:${identity}`, isChat ? 10 : 100, isChat ? 5 : 60,
        );
        if (!result.allowed) {
            res.setHeader("Retry-After", result.retryAfter);
            res.status(429).json({ error: "Too many attempts" });
            return;
        }
        next();
    } catch {
        next(createHttpError(503, "Request limiting temporarily unavailable"));
    }
};
export default rateLimitDefault;
