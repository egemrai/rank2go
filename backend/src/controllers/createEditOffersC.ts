import { RequestHandler } from "express";
import createHttpError from "http-errors";
// import * as LolOfferModels from "../models/offers/lol"
// import * as ValorantOfferModels from "../models/offers/valorant"
// import { Model } from "mongoose";
import { Error as MongooseError, isObjectIdOrHexString } from "mongoose";
import UserModel from "../models/user";
import { markOfferForSearchSync } from "../jobs/searchSync";
import offerModelMap from "../utils/offerModelMap";


// // eslint-disable-next-line @typescript-eslint/no-explicit-any
//     const offerModelMap : Record<string, Model<any>> = {
//         "LolAccount": LolOfferModels.LolAccountModel,
//         "LolBoost": LolOfferModels.LolBoostModel,
//         "LolRP": LolOfferModels.LolRPModel,
//         "LolCoach": LolOfferModels.LolCoachModel,
//         "ValorantAccount": ValorantOfferModels.ValorantAccountModel,
//         "ValorantBoost": ValorantOfferModels.ValorantBoostModel,
//         "ValorantVP": ValorantOfferModels.ValorantVPModel,
//         "ValorantCoach": ValorantOfferModels.ValorantCoachModel,
//     }

/*---------------------------DeleteOffer---------------------------------*/
interface deleteOfferURLQUery{
    _id: string,
    sellerId: string,
    serviceName: string,
}

export const deleteOffer: RequestHandler<unknown, unknown, unknown, deleteOfferURLQUery> = async (req, res, next) => {
    try {
        const userId = req.session.userId;
        if (!userId) throw createHttpError(401, "User not authenticated");
        const { serviceName, _id } = req.query;
        if (typeof serviceName !== "string" || !Object.prototype.hasOwnProperty.call(offerModelMap, serviceName) ||
            typeof _id !== "string" || !isObjectIdOrHexString(_id)) throw createHttpError(400, "Invalid offer");
        const selectedModel = offerModelMap[serviceName];
        await selectedModel.db.transaction(async session => {
            const offer = await selectedModel.findById(_id).session(session).exec();
            if (!offer) throw createHttpError(404, "Offer not found");
            if (offer.sellerId.toString() !== userId.toString()) throw createHttpError(403, "User can't access this offer");
            await offer.deleteOne({ session });
            await markOfferForSearchSync(offer._id, serviceName, session);
        });
        res.sendStatus(204);
    } catch (error) { next(error); }
};

/*--------------------------CreateGenericOffer-----------------------------*/
export const createOffer:RequestHandler = async(req,res,next)=>{
    try {
        const userId = req.session.userId;

        if (!userId) {
            throw createHttpError(401, "User not authenticated");
        }

        const credentials = req.body;

        if (!credentials || typeof credentials !== "object" || Array.isArray(credentials)) {
            throw createHttpError(400, "Invalid offer data");
        }

        const { categoryName, serviceName } = credentials;

        if (typeof categoryName !== "string" || typeof serviceName !== "string") {
            throw createHttpError(400, "Invalid category or service");
        }

        const modelName = categoryName + serviceName;

        if (!Object.prototype.hasOwnProperty.call(offerModelMap, modelName)) {
            throw createHttpError(400, "Invalid service");
        }

        const allowedFields = [
            "title", "description", "price", "currency",
            "server", "rank", "champions", "skins", "agents",
            "deliveryTime", "stock", "desiredRank", "serviceType",
            "duration", "value",
        ];
        const data: Record<string, unknown> = {};

        for (const field of allowedFields) {
            if (Object.prototype.hasOwnProperty.call(credentials, field)) {
                const value = credentials[field];
                data[field] = typeof value === "string" ? value.trim() : value;
            }
        }

        data.categoryName = categoryName;
        data.serviceName = modelName;
        data.sellerId = userId;

        for (const field of ["price", "stock"]) {
            if (typeof data[field] !== "number" && typeof data[field] !== "string") {
                throw createHttpError(400, `Invalid ${field}`);
            }
        }

        const selectedModel = offerModelMap[modelName];
        const offer = new selectedModel(data);
        await offer.validate();

        if (!Number.isFinite(offer.price) || offer.price <= 0) {
            throw createHttpError(400, "Price must be greater than zero");
        }

        if (!Number.isSafeInteger(offer.stock) || offer.stock < 0) {
            throw createHttpError(400, "Stock must be a non-negative integer");
        }

        const createdOffer = await selectedModel.db.transaction(async session => {
            const created = await offer.save({ session });
            await markOfferForSearchSync(created._id, modelName, session);
            return created;
        });

        res.status(200).json(createdOffer);
    } catch (error) {
        if (error instanceof MongooseError.ValidationError) {
            next(createHttpError(400, "Invalid or missing offer fields"));
            return;
        }
        next(error)
    }
}

/*--------------------------EditGenericOffer-----------------------------*/
interface EditOfferBody{
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    credentials: Record<string,any>,
    editIdData:{
        _id: string,
        sellerId: string,
    }
}

export const editOffer:RequestHandler<unknown,unknown,EditOfferBody,unknown> = async(req,res,next)=>{
    try {
        const userId = req.session.userId;

        if (!userId) {
            throw createHttpError(401, "User not authenticated");
        }

        const credentials = req.body?.credentials;
        const offerId = req.body?.editIdData?._id;

        if (
            !credentials ||
            typeof credentials !== "object" ||
            Array.isArray(credentials)
        ) {
            throw createHttpError(400, "Invalid offer data");
        }

        if (typeof offerId !== "string" || !isObjectIdOrHexString(offerId)) {
            throw createHttpError(400, "Invalid offer ID");
        }

        const { categoryName, serviceName } = credentials;

        if (
            typeof categoryName !== "string" ||
            typeof serviceName !== "string"
        ) {
            throw createHttpError(400, "Invalid category or service");
        }

        const modelName = categoryName + serviceName;

        if (!Object.prototype.hasOwnProperty.call(offerModelMap, modelName)) {
            throw createHttpError(400, "Invalid service");
        }

        const selectedModel = offerModelMap[modelName];
        const updatedOffer = await selectedModel.db.transaction(async session => {
            const offer = await selectedModel.findById(offerId).session(session).exec();

            if (!offer) {
                throw createHttpError(404, "Offer not found");
            }

            if (offer.sellerId.toString() !== userId.toString()) {
                const user = await UserModel.findById(userId)
                    .select("role")
                    .lean()
                    .exec();

                if (!user || user.role !== "admin") {
                    throw createHttpError(403, "User can't access this offer");
                }
            }

            const editableFields = [
                "title", "description", "price", "currency", "active",
                "server", "rank", "champions", "skins", "agents",
                "deliveryTime", "stock", "desiredRank", "serviceType",
                "duration", "value",
            ];

            for (const field of editableFields) {
                if (Object.prototype.hasOwnProperty.call(credentials, field)) {
                    const value = credentials[field];
                    if (["price", "stock"].includes(field) && typeof value !== "string" && typeof value !== "number") {
                        throw createHttpError(400, "Invalid price or stock");
                    }
                    if (field === "active" && typeof value !== "boolean") throw createHttpError(400, "Invalid active state");
                    offer.set(field, typeof value === "string" ? value.trim() : value);
                }
            }

            await offer.validate();
            if (!Number.isFinite(offer.price) || offer.price <= 0 || !Number.isSafeInteger(offer.stock) || offer.stock < 0) {
                throw createHttpError(400, "Invalid price or stock");
            }
            const updated = await offer.save({ session });
            await markOfferForSearchSync(updated._id, modelName, session);
            return updated;

        });

        res.status(200).json(updatedOffer);

    } catch (error) {
        if (error instanceof MongooseError.ValidationError) {
            next(createHttpError(400, "Invalid or missing offer fields"));
            return;
        }
        next(error)
    }
}






// /*--------------------------createLolBoost-----------------------------*/

// interface LolBoostBody{
//     server: string,
//     desiredRank: string,
//     title: string,
//     description: string,
//     price: number,
//     currency: string,
//     deliveryTime: number,
//     stock: number,
//     duration: number,
//     serviceType: string,
// }

// export const createLolBoostOffer:RequestHandler<unknown,unknown,LolBoostBody,unknown> = async(req, res, next)=>{
//     const {server,desiredRank,title,description,price,currency,deliveryTime,stock,duration,serviceType} = req.body
//     const userId = req.session.userId

//     try {
//         if(!server || !desiredRank || !title || !description || !price || !currency || !deliveryTime || !stock || !duration || !serviceType){
//             throw createHttpError(400,"LolBoostCredentials missing")
//         }
        
//         if(!userId){
//             throw createHttpError(400,"userId(seller) missing")
//         } 

//         const newLolBoost= await LolOfferModels.LolBoostModel.create({
//             sellerId: userId,
//             categoryName: "Lol",
//             serviceName: "LolBoost",
//             server: server,
//             desiredRank: desiredRank,
//             title: title,
//             description: description,
//             price: price,
//             currency: currency,
//             deliveryTime: deliveryTime,
//             stock: stock,
//             duration: duration,
//             serviceType: serviceType,
//         })

//         res.status(200).json(newLolBoost)

//     } catch (error) {
//         next(error)
//     }

// }

// /*--------------------------editLolBoost-----------------------------*/
// interface LolBoostEditBody{
//     credentials:{
//         server: string,
//         desiredRank: string,
//         title: string,
//         description: string,
//         price: number,
//         currency: string,
//         deliveryTime: number,
//         stock: number,
//         duration: number,
//         serviceType: string,
//     },
//     editIdData:{
//         _id: string,
//         sellerId: string,
//     }
// }
// export const editLolBoostOffer:RequestHandler<unknown,unknown,LolBoostEditBody,unknown> = async(req,res,next) =>{
//     const {server,desiredRank,title,description,price,currency,deliveryTime,stock,duration,serviceType} = req.body.credentials
//     const {_id,sellerId} = req.body.editIdData
//     const userId = req.session.userId

//     try {
//         if(!userId){
//             throw createHttpError(404, "session userId missing")
//         }

//         if(!server || !desiredRank || !title || !description || !price || !currency|| !deliveryTime || !stock || !duration || !serviceType){
//             throw createHttpError(400,"LolBoostEditCredentials missing")
//         } 

//         if(userId.toString()!==sellerId){
//             throw createHttpError(404,"User can't access this offer")
//         }

//         const lolBoostOffer = await LolOfferModels.LolBoostModel.findById(_id).exec()

//         if(!lolBoostOffer){
//             throw createHttpError(404,"lolAccountOffer not found")
//         }

//         lolBoostOffer.server= server
//         lolBoostOffer.desiredRank= desiredRank
//         lolBoostOffer.title= title
//         lolBoostOffer.description= description
//         lolBoostOffer.price= price
//         lolBoostOffer.currency= currency
//         lolBoostOffer.deliveryTime= deliveryTime
//         lolBoostOffer.stock= stock
//         lolBoostOffer.duration= duration
//         lolBoostOffer.serviceType= serviceType

        
//         const updatedLolBoostOffer = await lolBoostOffer.save();

//         res.status(200).json(updatedLolBoostOffer);

//     } catch (error) {
//         next(error)
//     }
// }


