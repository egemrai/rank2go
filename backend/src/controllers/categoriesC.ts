import { RequestHandler } from "express";
import CategoryModel from "../models/category"
import ServiceModel from "../models/service"
import createHttpError from "http-errors";
import { isObjectIdOrHexString } from "mongoose";

export const searchServices: RequestHandler = async (req, res, next) => {
    try {
        const { q, cursor, limit: requestedLimit } = req.query;
        if (typeof q !== "string" || q.length > 80 ||
            (cursor !== undefined && (typeof cursor !== "string" || !isObjectIdOrHexString(cursor))) ||
            (requestedLimit !== undefined && (typeof requestedLimit !== "string" || !/^\d{1,2}$/.test(requestedLimit)))) {
            throw createHttpError(400, "Invalid search parameters");
        }

        const limit = requestedLimit === undefined ? 12 : Number(requestedLimit);
        if (limit < 1 || limit > 24) throw createHttpError(400, "Invalid search limit");

        const query = q.trim().replace(/\s+/g, " ");
        if (query.length < 2) {
            res.json({ items: [], nextCursor: null });
            return;
        }

        const categories = await CategoryModel.find({ active: true })
            .select({ name: 1, _id: 0 }).lean().exec();
        const tokens = query.split(" ").map(token => new RegExp(
            token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"
        ));

        const results = await ServiceModel.find({
            active: true,
            categoryName: { $in: categories.map(category => category.name) },
            ...(cursor ? { _id: { $gt: cursor } } : {}),
            $and: tokens.map(token => ({
                $or: [{ categoryName: token }, { serviceName: token }],
            })),
        }).sort({ _id: 1 }).limit(limit + 1)
            .select({ _id: 1, categoryName: 1, serviceName: 1 }).lean().exec();

        const items = results.slice(0, limit);
        res.json({
            items,
            nextCursor: results.length > limit ? items[items.length - 1]._id.toString() : null,
        });
    } catch (error) {
        next(error);
    }
};

export const getCategories:RequestHandler= async (req, res, next) => {
    try {
        const allCategories = await CategoryModel.find({active: true}).exec()
        res.status(200).json(allCategories)
    } catch (error) {
        next(error)
    }
}



interface getServicesParam{
    categoryName: string
}
export const getServices: RequestHandler<getServicesParam, unknown, unknown, unknown> = async (req, res, next) => {
    const categoryName= req.params.categoryName // categoryName 2 kelime olursa aradaki %20 kendiliğinden ignorelanıyor
    //const testGameName= req.query //rep query testi, gameName yerine bunu yazınca ?testGameName değeri urlde neye eşitse o dönüyor
    try {
        if(!categoryName){
                    throw createHttpError(400, "Service seçmek için categoryName yok");
                }
        const services= await ServiceModel.find({active: true, categoryName:{$regex:categoryName, $options: "i"}})  //exec() yok ve çalışıyor araştır
        
        res.status(200).json(services)
    } catch (error) {
        next(error)
    }
}


