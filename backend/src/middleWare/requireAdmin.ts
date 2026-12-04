import { RequestHandler } from "express";
import createHttpError from "http-errors";
import UserModel from "../models/user";

export const requireAdmin: RequestHandler = async (req, res, next) => {
    try {
        const userId = req.session.userId;

        if (!userId) {
            throw createHttpError(401, "User not authenticated");
        }

        const user = await UserModel.findById(userId)
            .select("role +emailVerifiedAt")
            .lean()
            .exec();

        if (!user) {
            throw createHttpError(401, "User not authenticated");
        }

        if (user.role !== "admin") {
            throw createHttpError(403, "Admin access required");
        }
        if (!user.emailVerifiedAt) throw createHttpError(403, "Verify your email in Account > User settings to use admin actions.");

        next();
    } catch (error) {
        next(error);
    }
};
