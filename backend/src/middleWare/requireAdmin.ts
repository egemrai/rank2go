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
            .select("role")
            .lean()
            .exec();

        if (!user) {
            throw createHttpError(401, "User not authenticated");
        }

        if (user.role !== "admin") {
            throw createHttpError(403, "Admin access required");
        }

        next();
    } catch (error) {
        next(error);
    }
};
