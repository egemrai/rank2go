import { RequestHandler } from "express";
import createHttpError from "http-errors";

export const ifAuthenticated: RequestHandler = (req, res, next) => {
    if (!req.session.userId) {
        next(createHttpError(401, "User not authenticated"));
        return;
    }
    next();
};
