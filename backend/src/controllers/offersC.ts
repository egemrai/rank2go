import { RequestHandler } from "express";
import createHttpError from "http-errors";
import * as LolOfferModels from "../models/offers/lol"
import * as ValorantOfferModels from "../models/offers/valorant"
import UserModel from "../models/user"
import { isObjectIdOrHexString, Model } from "mongoose";
import soldOfferModel from "../models/soldOffer";
import { io } from "../server";
import { userSocketMap } from "../server";
import { markOfferForSearchSync } from "../jobs/searchSync";

interface getOffersQuery{
    nosqlTableName: string
    username: string
    filter: string
    sort:string
}

// offers çekmeyi ES üzerinden yapıyorum artık, getOffers kullanılmıyor olması lazım şu an
//getOffersda sellerUsername erişmek için 2 kere fetch kullandım, performansı düşürüyodur fyi. ege
export const getOffers: RequestHandler<unknown,unknown,unknown,getOffersQuery> = async (req, res, next) => {
    const nosqlTableName= req.query.nosqlTableName
    const username= req.query.username
    
    let responseWithUsername
try {
    if (typeof nosqlTableName !== "string" || !nosqlTableName) {
        throw createHttpError(404,"nosqlTableName yok knk")
    }
    
    
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const modelMap: Record<string, Model<any>> = {
        "LolModel": LolOfferModels.LolModel,
        "LolAccountModel": LolOfferModels.LolAccountModel,
        "LolBoostModel": LolOfferModels.LolBoostModel,
        "LolRPModel": LolOfferModels.LolRPModel,
        "LolCoachModel": LolOfferModels.LolCoachModel,
        "ValorantModel": ValorantOfferModels.ValorantModel,
        "ValorantAccountModel": ValorantOfferModels.ValorantAccountModel,
        "ValorantBoostModel": ValorantOfferModels.ValorantBoostModel,
        "ValorantVPModel": ValorantOfferModels.ValorantVPModel,
        "ValorantCoachModel": ValorantOfferModels.ValorantCoachModel,
    };
    
    const SelectedModel = modelMap[nosqlTableName]
        if (!Object.prototype.hasOwnProperty.call(modelMap, nosqlTableName)) {
            throw createHttpError(400, `Geçersiz modelName: ${nosqlTableName}`);
        }
        
    const    response = await SelectedModel.find({active: true}).lean().exec()  //active : "true" şeklinde arattığım için boş dönüyormuş
    //sellerUsername eklemek için lean() kullandım, fetchlenen mongoose datasını direkt js'e çeviriyor. yoksa yeni key ekleme çalışmadı. spread ile yapınca lean() olmadan da çalıştı, mongoose'un _doc:{} objesi dışında farklı bir obje olarak _doc:{}, serllerUsername:'test' olarak ekledi
    
    
    //sellerUsername EKLEME KISMI: sellerId ile kullanıcı datasından username çekip, offer object'ine ekledim
    responseWithUsername= await Promise.all(response.map( async offer => //map içinde await için Promise.all kullandım
        // (offer = {...offer, "sellerUsername": "test"})
        {
        const fetchedSellerUsernameObj=  await UserModel.findById(offer.sellerId.toString()).exec()
        if (!fetchedSellerUsernameObj) {
            throw createHttpError(400, `missing seller username Object: ${fetchedSellerUsernameObj}`);
        }
            offer["sellerUsername"] = fetchedSellerUsernameObj.username
            return(offer)
        }
    ))
    //USERNAME VARSA FİLTRELEME KISMI, offer'a sellerUsername yazmak için hazır önceden fetch kodu vardı, sadece filtre ekledim
    if(username){
        responseWithUsername = responseWithUsername.filter((offer)=>{
            return offer["sellerUsername"]===username
        })
    }
                            
    res.status(200).json(responseWithUsername)

} catch (error) {
    next(error)
}
}

//herhangi bir smallOffer'a tıkladıktan sonra açılan offer için bilgi çekme
interface getOfferQuery {
    _id: string,
    nosqlTableName: string
}
interface GetOfferTest{
    sellerId: string,
    _id: string,
    [x:string]:string,
}
export const getOffer: RequestHandler<unknown,unknown,unknown,getOfferQuery> = async (req, res, next) => {
    const nosqlTableName= req.query.nosqlTableName
    const _id = req.query._id
try {
    if (typeof nosqlTableName !== "string" || !nosqlTableName) {
        throw createHttpError(404,"nosqlTableName yok knk")
    }
    if (typeof _id !== "string" || !isObjectIdOrHexString(_id)) {
        throw createHttpError(404,"_id yok knk")
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const modelMap: Record<string, Model<any>> = {
        "LolModel": LolOfferModels.LolModel,
        "LolAccountModel": LolOfferModels.LolAccountModel,
        "LolBoostModel": LolOfferModels.LolBoostModel,
        "LolRPModel": LolOfferModels.LolRPModel,
        "LolCoachModel": LolOfferModels.LolCoachModel,
        "ValorantModel": ValorantOfferModels.ValorantModel,
        "ValorantAccountModel": ValorantOfferModels.ValorantAccountModel,
        "ValorantBoostModel": ValorantOfferModels.ValorantBoostModel,
        "ValorantVPModel": ValorantOfferModels.ValorantVPModel,
        "ValorantCoachModel": ValorantOfferModels.ValorantCoachModel,
    };
    
    const SelectedModel = modelMap[nosqlTableName];
        if (!Object.prototype.hasOwnProperty.call(modelMap, nosqlTableName)) {
            throw createHttpError(400, `Geçersiz modelName: ${nosqlTableName}`);
        }

    const offer = await SelectedModel.findById(_id).lean<GetOfferTest | null>().exec()
    if( !offer ){
        throw createHttpError(400, `offer yok`);
    }

    //offer'a sellerUsername ekleme kısmı
    const sellerUsername = await UserModel.findById(offer.sellerId.toString()).exec()
    if(!sellerUsername){
        throw createHttpError(400, `sellerUsername yok`);
    }
    // const response = offer.toObject()  //lean() olmadan fetch ettikten sonra, offer'ı böyle object yapıp "sellerUsername" eklemiştim. Sonra tüm fonksiyonlar aynı olsun diye buna da lean ekledim
    const response = offer
    response["sellerUsername"] = sellerUsername.username
    res.status(200).json(response)

} catch (error) {
    next(error)
}
}




// manage offer page için kullanıcının idsi ile offer arama fonksiyonu, tüm collectionlarda arama yapılacağı için 1'den çok arama
//  olucak ve toplanan tüm offer datasını 1 arrayde birleştirip return edicem. session.Id ile arama yapıcam

//userProfilePage için satıcının tüm offer'larını da buradan fetch edicem, başkasının profile bakınca session.userId olmadığı için
// query ile username yollayıp, sellerId bulmak için önce databasede arama yapıcam, sonra id ile tüm offerları fetch kısmı aynı.
// yani manageOffer için kullanılan fonksiyonu, userProfile için de kullanılır hale getiricem
export const getOffersForManageOffers:RequestHandler = async(req,res,next)=>{
    const user_id= req.session.userId 
    try {
        
        if(!user_id){
            throw createHttpError(401, "User not authenticated")
        }    
        
        // const fetchedLolOffers = await LolModel.find({sellerId: user_id}).exec()
        // const fetchedValorantOffers = await ValorantModel.find({sellerId: user_id}).exec()

        // const allOffers = fetchedLolOffers.concat(fetchedValorantOffers)

            const [fetchedLolOffers, fetchedValorantOffers] = await Promise.all([
                LolOfferModels.LolModel.find({ sellerId: user_id }).exec(),
                ValorantOfferModels.ValorantModel.find({ sellerId: user_id }).exec()
            ]);

            const allOffers = [...fetchedLolOffers, ...fetchedValorantOffers];

    
            res.status(200).json(allOffers)
        
        
       

    } catch (error) {
        next(error)
    }
}

interface getOffersForUserProfileQuery{
    username?: string
}

export const getOffersForUserProfile:RequestHandler<unknown,unknown,unknown,getOffersForUserProfileQuery> = async(req,res,next) =>{
    const username= req.query.username
    try {

        if (typeof username !== "string" || !username.trim() || username.length > 100) {
            throw createHttpError(400, "Invalid username")
        }

        const fetchedUserId= await UserModel.findOne({username: username}, "_id").exec() //sadece _id datasını aldım, performans için
        if(!fetchedUserId){
            throw createHttpError(404, "User not found");
        }

        const [fetchedLolOffers, fetchedValorantOffers] = await Promise.all([
            LolOfferModels.LolModel.find({ sellerId: fetchedUserId._id, active: true }).exec(),
            ValorantOfferModels.ValorantModel.find({ sellerId: fetchedUserId._id, active: true }).exec()
        ]);
        

        const allOffers= [...fetchedLolOffers,...fetchedValorantOffers]

        res.status(200).json(allOffers)

    } catch (error) {
        next(error)
    }

}

interface SoldOfferBody{
    amount:number, offerDetails:object, buyAmount:number, categoryName:string, serviceName:string, sellerId:string,
    currency:string, description:string, price:number, title:string, _id:string,
    server?:string, rank?:string, champions?:number, skins?:number, deliveryTime?:number, stock?:number, 
    desiredRank?:string, serviceType?: string, agents?:number
    
}

export const createSoldOffer:RequestHandler<unknown,unknown,SoldOfferBody,unknown> = async (req,res,next)=>{
const buyerId = req.session.userId
const {buyAmount:quantity,serviceName, _id:offerId} = req.body ?? {}

try {

    if (!buyerId) {
        throw createHttpError(401, "User not authenticated")
    }
    if (typeof offerId !== "string" || !isObjectIdOrHexString(offerId)) {
        throw createHttpError(400, "Invalid offer ID")
    }
    if (typeof serviceName !== "string" || !serviceName) {
        throw createHttpError(400, "Invalid service")
    }
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
        throw createHttpError(400, "Quantity must be a positive integer")
    }


    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const modelMap: Record<string, Model<any>> = {
        "LolModel": LolOfferModels.LolModel,
        "LolAccountModel": LolOfferModels.LolAccountModel,
        "LolBoostModel": LolOfferModels.LolBoostModel,
        "LolRPModel": LolOfferModels.LolRPModel,
        "LolCoachModel": LolOfferModels.LolCoachModel,
        "ValorantModel": ValorantOfferModels.ValorantModel,
        "ValorantAccountModel": ValorantOfferModels.ValorantAccountModel,
        "ValorantBoostModel": ValorantOfferModels.ValorantBoostModel,
        "ValorantVPModel": ValorantOfferModels.ValorantVPModel,
        "ValorantCoachModel": ValorantOfferModels.ValorantCoachModel,
    }
    const serviceNameModel = serviceName.concat("Model")
    const offerModel = modelMap[serviceNameModel]
    if(!offerModel){
        throw createHttpError(400,"createSoldOffer, stock kontrol fetch için offerModel yok")
    }
    const newSoldOffer = await offerModel.db.transaction(async (session) => {
        const boughtOffer = await offerModel.findOneAndUpdate(
            {
                _id: offerId,
                active: true,
                sellerId: { $ne: buyerId },
                stock: { $gte: quantity },
            },
            {
                $inc: { stock: -quantity },
            },
            {
                new: true,
                session,
            }
        );

        if (!boughtOffer) {
            throw createHttpError(409, "Offer unavailable or insufficient stock");
        }

        if (!Number.isFinite(boughtOffer.price) || boughtOffer.price <= 0 || !Number.isFinite(boughtOffer.price * quantity)) {
            throw createHttpError(400, "Invalid offer price");
        }

        if (!Number.isSafeInteger(boughtOffer.stock)) {
            throw createHttpError(400, "Invalid offer stock");
        }

        const [order] = await soldOfferModel.create([{
            buyerId,
            quantity,
            categoryName: boughtOffer.categoryName,
            serviceName: boughtOffer.serviceName,
            sellerId: boughtOffer.sellerId,
            currency: boughtOffer.currency,
            description: boughtOffer.description,
            unitPrice: boughtOffer.price,
            totalAmount: boughtOffer.price * quantity,
            title: boughtOffer.title,
            offerDetails: {
                server: boughtOffer.server ?? "",
                rank: boughtOffer.rank ?? "",
                champions: boughtOffer.champions ?? "",
                skins: boughtOffer.skins ?? "",
                deliveryTime: boughtOffer.deliveryTime ?? "",
                stock: boughtOffer.stock,
                desiredRank: boughtOffer.desiredRank ?? "",
                serviceType: boughtOffer.serviceType ?? "",
                agents: boughtOffer.agents ?? "",
            },
            offerCredentials: [],
        }], { session });

        await markOfferForSearchSync(boughtOffer._id, boughtOffer.serviceName, session);
        return order;
    }, { readPreference: "primary" });

    const sellerSocketId = userSocketMap.get(newSoldOffer.sellerId.toString())
    const message = "ürün satıldı kanks"
    if(sellerSocketId){
        sellerSocketId.forEach(eachSocketId=>
            io.to(eachSocketId).emit("soldOfferNotificationForSellerFromServer",{
                message,
                newSoldOffer
            })
        )
    }

    res.status(200).json(newSoldOffer)
} catch (error) {
    next(error)
}
}

export const fetchSoldOffers:RequestHandler= async(req,res,next)=>{
    const userId = req.session.userId
    try {
        if (!userId) throw createHttpError(401, "User not authenticated");
        const fetchedSoldOffers = await soldOfferModel.find({sellerId:userId})
        res.status(200).json(fetchedSoldOffers)
    } catch (error) {
        next(error)
    }
}

export const fetchBoughtOffers:RequestHandler= async(req,res,next)=>{
    const userId = req.session.userId
    try {
        if (!userId) throw createHttpError(401, "User not authenticated");
        const fetchedBoughtOffers = await soldOfferModel.find({buyerId:userId})
        res.status(200).json(fetchedBoughtOffers)
    } catch (error) {
        next(error)
    }
}

//USERPROFILE ICIN SOLDOFFERFETCH
const publicReviewFields = {
    _id: 1,
    title: 1,
    sellerId: 1,
    buyerId: 1,
    sellerRating: 1,
    sellerComment: 1,
    buyerRating: 1,
    buyerComment: 1,
} as const;

interface fetchSoldOffersWithIdQuery{
    userId: string
}
export const fetchSoldOffersWithId:RequestHandler<unknown,unknown,unknown,fetchSoldOffersWithIdQuery>= async(req,res,next)=>{
    const userId = req.query.userId
    try {
        if (typeof userId !== "string" || !isObjectIdOrHexString(userId)) {
            throw createHttpError(400, "Invalid user ID")
        }
        const fetchedSoldOffers = await soldOfferModel.find({sellerId:userId, stage: { $in: ["completed", "confirmed"]}})
            .select(publicReviewFields)
        res.status(200).json(fetchedSoldOffers)
    } catch (error) {
        next(error)
    }
}

export const fetchBoughtOffersWithId:RequestHandler<unknown,unknown,unknown,fetchSoldOffersWithIdQuery>= async(req,res,next)=>{
    const userId = req.query.userId
    try {
        if (typeof userId !== "string" || !isObjectIdOrHexString(userId)) {
            throw createHttpError(400, "Invalid user ID")
        }
        const fetchedBoughtOffers = await soldOfferModel.find({buyerId:userId, stage:{ $in: ["completed", "confirmed"]}})
            .select(publicReviewFields)
        res.status(200).json(fetchedBoughtOffers)
    } catch (error) {
        next(error)
    }
}


//TransactionPage için 1 tane soldOffer fetch
interface fetchSoldOfferWithIdQuery{
    _id: string
}
export const fetchSoldOfferWithId:RequestHandler<unknown,unknown,unknown,fetchSoldOfferWithIdQuery>= async(req,res,next)=>{
    const offerId = req.query._id
    const userId = req.session.userId
    try {
        if (!userId) {
            throw createHttpError(401, "User not authenticated")
        }
        if (typeof offerId !== "string" || !isObjectIdOrHexString(offerId)) {
            throw createHttpError(400, "Invalid order ID")
        }
        const fetchedBoughtOffer = await soldOfferModel.findOne({
            _id: offerId,
            $or: [{sellerId: userId}, {buyerId: userId}],
        })
        if (!fetchedBoughtOffer) {
            throw createHttpError(404, "Order not found")
        }
        res.status(200).json(fetchedBoughtOffer)
    } catch (error) {
        next(error)
    }
}

export const setSeenAllTrue:RequestHandler= async(req,res,next)=>{
    const userId = req.session.userId
    try {
        if (!userId) throw createHttpError(401, "User not authenticated");
        const fetchedSoldOffers = await soldOfferModel.find({sellerId:userId, seenBySeller:false})
        const fetchedBoughtOffers = await soldOfferModel.find({buyerId:userId, seenByBuyer:false})


        const setSeenBySellerTrue= await Promise.all(
            fetchedSoldOffers.map(async(offer)=>{
                offer.seenBySeller= true
                await offer.save()
                return offer
            })    
        )    
        const setSeenByBuyerTrue= await Promise.all(
            fetchedBoughtOffers.map(async (offer)=>{
                offer.seenByBuyer= true
                await offer.save()
                return offer
            })   
        )

        const test = [...setSeenBySellerTrue,...setSeenByBuyerTrue]

        res.status(200).json(test)
    } catch (error) {
        next(error)
    }
}

interface SoldOfferForm{  // react hook form type'ı için bunu ekstra yaptım
    offerCredentials: {
        accountId:string,
        accountPassword:string,
        email:string,
        emailPassword:string,
        serviceConfirm:string,
        code:string,
        extraNotes:string}[]
    }

interface SoldOfferCredentials{
    
    offerCredentials: SoldOfferForm,
    soldOfferId:string
}
export const setSoldOfferCredentials: RequestHandler<unknown, unknown, SoldOfferCredentials, unknown> = async (req, res, next) => {
    try {
        const sellerId = req.session.userId;
        if (!sellerId) throw createHttpError(401, "User not authenticated");
        const credentials = req.body?.offerCredentials?.offerCredentials;
        const soldOfferId = req.body?.soldOfferId;
        if (typeof soldOfferId !== "string" || !isObjectIdOrHexString(soldOfferId) ||
            !Array.isArray(credentials) || credentials.length < 1 || credentials.length > 100) {
            throw createHttpError(400, "Invalid delivery data");
        }
        const fields = ["accountId", "accountPassword", "email", "emailPassword", "serviceConfirm", "code", "extraNotes"];
        const safeCredentials = credentials.map(row => {
            if (!row || typeof row !== "object" || Array.isArray(row)) throw createHttpError(400, "Invalid delivery data");
            const safe: Record<string, string> = {};
            for (const field of fields) {
                const value = row[field as keyof typeof row];
                if (value !== undefined) {
                    if (typeof value !== "string" || value.length > 10000) throw createHttpError(400, "Invalid delivery field");
                    safe[field] = value;
                }
            }
            return safe;
        });
        const order = await soldOfferModel.findOneAndUpdate(
            { _id: soldOfferId, sellerId, stage: "preparing" },
            { $set: { offerCredentials: safeCredentials } },
            { new: true, runValidators: true },
        ).exec();
        if (!order) throw createHttpError(404, "Order unavailable for delivery");
        res.status(200).json(order);
    } catch (error) { next(error); }
};

interface editSoldOfferRatingBody{
    
    ratingData: {rating:string,comment:string},
    soldOfferId:string
}

export const editSoldOfferRating: RequestHandler<unknown, unknown, editSoldOfferRatingBody, unknown> = async (req, res, next) => {
    try {
        const userId = req.session.userId;
        if (!userId) throw createHttpError(401, "User not authenticated");

        const { soldOfferId, ratingData } = req.body ?? {};
        if (
            typeof soldOfferId !== "string" ||
            !isObjectIdOrHexString(soldOfferId) ||
            !ratingData ||
            !["positive", "negative"].includes(ratingData.rating) ||
            typeof ratingData.comment !== "string" ||
            ratingData.comment.length > 5000
        ) {
            throw createHttpError(400, "Invalid rating");
        }

        const order = await soldOfferModel.findOne({
            _id: soldOfferId,
            $or: [{ sellerId: userId }, { buyerId: userId }],
        }).lean().exec();

        if (!order) throw createHttpError(404, "Order not found");
        if (!["confirmed", "completed"].includes(order.stage)) {
            throw createHttpError(409, "Order is not ready for rating");
        }
        if (!order.confirmedAt) {
            throw createHttpError(409, "Order confirmation date is unavailable");
        }

        const deadline = new Date(order.confirmedAt);
        if (!Number.isFinite(deadline.getTime())) {
            throw createHttpError(409, "Order confirmation date is invalid");
        }

        // One calendar month after confirmation, clamped to the target month.
        const confirmationDay = deadline.getUTCDate();
        deadline.setUTCDate(1);
        deadline.setUTCMonth(deadline.getUTCMonth() + 1);
        const lastDay = new Date(Date.UTC(
            deadline.getUTCFullYear(),
            deadline.getUTCMonth() + 1,
            0
        )).getUTCDate();
        deadline.setUTCDate(Math.min(confirmationDay, lastDay));

        if (deadline.getTime() <= Date.now()) {
            throw createHttpError(409, "Rating edit deadline passed");
        }

        const seller = order.sellerId.toString() === userId.toString();
        const actor = seller ? "sellerId" : "buyerId";
        const flag = seller ? "sellerEditedRating" : "buyerEditedRating";
        const rating = seller ? "buyerRating" : "sellerRating";
        const comment = seller ? "buyerComment" : "sellerComment";

        const updated = await soldOfferModel.findOneAndUpdate({
            _id: soldOfferId,
            [actor]: userId,
            [flag]: false,
            confirmedAt: order.confirmedAt,
            stage: { $in: ["confirmed", "completed"] },
        }, {
            $set: {
                [rating]: ratingData.rating,
                [comment]: ratingData.comment,
                [flag]: true,
            },
        }, { new: true, runValidators: true }).exec();

        if (!updated) {
            throw createHttpError(409, "Rating already edited or order unavailable");
        }
        res.status(200).json(true);
    } catch (error) {
        next(error);
    }
};

interface SetSoldOfferStageBody{
    soldOfferId:string
    offerStage:string
}
export const setSoldOfferStage:RequestHandler<unknown,unknown,SetSoldOfferStageBody,unknown> = async(req,res,next) =>{
    try {
        const userId = req.session.userId;
        const soldOfferId = req.body?.soldOfferId;
        const stage = req.body?.offerStage;

        if (!userId) {
            throw createHttpError(401, "User not authenticated");
        }
        if (typeof soldOfferId !== "string" || !isObjectIdOrHexString(soldOfferId)) {
            throw createHttpError(400, "Invalid order ID");
        }

        const transitions = {
            preparing: { from: "pending", actor: "sellerId" },
            ready: { from: "preparing", actor: "sellerId" },
            viewed: { from: "ready", actor: "buyerId" },
            confirmed: { from: "viewed", actor: "buyerId" },
            canceled: { from: "confirmed", actor: "buyerId" },
        } as const;

        if (typeof stage !== "string" || !Object.prototype.hasOwnProperty.call(transitions, stage)) {
            throw createHttpError(400, "Invalid order stage");
        }

        const transition = transitions[stage as keyof typeof transitions];
        const ownerFilter = { _id: soldOfferId, [transition.actor]: userId };
        const changes: {
            stage: string;
            seenByBuyer?: boolean;
            seenBySeller?: boolean;
            confirmedAt?: Date;
        } = { stage };

        if (stage === "ready") changes.seenByBuyer = false;
        if (stage === "canceled") changes.seenBySeller = false;
        if (stage === "confirmed") changes.confirmedAt = new Date();

        const fetchedSoldOffer = await soldOfferModel.findOneAndUpdate(
            { ...ownerFilter, stage: transition.from },
            { $set: changes },
            { new: true, runValidators: true }
        ).exec();

        if (!fetchedSoldOffer) {
            const currentOffer = await soldOfferModel.findOne(ownerFilter).exec();
            if (!currentOffer) {
                throw createHttpError(404, "Order not found");
            }
            // A repeated request for the current stage must not update dates or notify again.
            if (currentOffer.stage === stage) {
                res.status(200).json(currentOffer);
                return;
            }
            throw createHttpError(409, "Order stage changed or transition is not allowed");
        }

        if (stage === "ready" || stage === "canceled") {
            const targetUserId = stage === "ready"
                ? fetchedSoldOffer.buyerId.toString()
                : fetchedSoldOffer.sellerId.toString();
            const targetSockets = userSocketMap.get(targetUserId);
            const event = stage === "ready"
                ? "boughtOfferNotificationForBuyerFromServer"
                : "canceledOfferNotificationForSellerFromServer";
            const message = stage === "ready"
                ? "satın aldığın ürünün bilgileri satıcı tarafından hazırlandı"
                : "sattığın ürün cancellandı";

            targetSockets?.forEach(socketId => {
                io.to(socketId).emit(event, { message, fetchedSoldOffer });
            });
        }

        res.status(200).json(fetchedSoldOffer);
    } catch (error) {
        next(error)
    }
}


//soldOfferslarda confirmed olanlar uygunsa completed yapma, postman üzerinden
export const setSoldOffersToComplited:RequestHandler = async(req,res,next)=>{
    try {
        const cutoff = new Date(
            Date.now() - 14 * 24 * 60 * 60 * 1000
        );

        await soldOfferModel.updateMany(
            {
                stage: "confirmed",
                $or: [
                    {
                        $expr: {
                            $ne: [
                                "$serviceName",
                                { $concat: ["$categoryName", "Account"] },
                            ],
                        },
                    },
                    {
                        confirmedAt: { $lt: cutoff },
                    },
                ],
            },
            {
                $set: { stage: "completed" },
            }
        );

        res.status(200).json(true);
    } catch (error) {
        next(error)
    }
}

//tüm soldoffersları silme, postman üzerinden
export const deleteAllBoughtOffers:RequestHandler= async(req,res,next)=>{  //Postman için tüm collection silme requesti, websitesinde yok
    try {
         await soldOfferModel.deleteMany({})
        res.status(200).json(true)
    } catch (error) {
        next(error)
    }
}

//eg
