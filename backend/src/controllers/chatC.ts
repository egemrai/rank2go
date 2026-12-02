import { RequestHandler } from "express";
import { Conversation as ConversationModel,Message as MessageModel } from "../models/chat";
import createHttpError from "http-errors";
import { isObjectIdOrHexString } from "mongoose";
import { io } from "../server";
import { userSocketMap } from "../server";
import UserModel from "../models/user";

// interface Conversation{  //populate kullandığım için type'ı bu şekilde vermem gerekiyor
//     participants:any
//     messages:Message[]
//     createdAt:string
//     updatedAt:string
// }

// interface Message{
//     senderId:any
//     receiverId:any
//     message:string
//     createdAt:string
//     updatedAt:string
//     seenByReceiver:boolean
//     sent:boolean
// }


export const fetchAllConversations:RequestHandler= async(req, res, next) =>{
    const userId = req.session.userId
    try {
        if(!userId){
            throw createHttpError(401, "User not authenticated")
        } 
        
        const allConversations = await ConversationModel.find({participants:{$in:[userId]}}).populate({
        path: "messages",
        populate: [
            { path: "senderId", model: "User" },
            { path: "receiverId", model: "User" }
        ]
        })
        .populate("participants")
        
        res.status(200).json(allConversations)
    } catch (error) {
        next(error)
    }
}

interface setSeenByReceiverTrueQuery{
    conversationId: string
}

export const setSeenByReceiverTrue:RequestHandler<unknown,unknown,unknown,setSeenByReceiverTrueQuery>= async(req, res, next) =>{
    try {
        const receiverId = req.session.userId;
        const conversationId = req.query.conversationId;

        if (!receiverId) {
            throw createHttpError(401, "User not authenticated");
        }
        if (typeof conversationId !== "string" || !isObjectIdOrHexString(conversationId)) {
            throw createHttpError(400, "Invalid conversation ID");
        }

        const conversation = await ConversationModel.findOne({
            _id: conversationId,
            participants: receiverId,
        })
            .select("participants messages")
            .lean()
            .exec();

        if (!conversation) {
            throw createHttpError(404, "Conversation not found");
        }

        const senderId = conversation.participants.find(
            participant => participant.toString() !== receiverId.toString()
        );
        if (!senderId) {
            throw createHttpError(404, "Conversation participant not found");
        }

        const result = await MessageModel.updateMany(
            {
                _id: { $in: conversation.messages },
                senderId,
                receiverId,
                seenByReceiver: false,
            },
            {
                $set: { seenByReceiver: true },
            }
        );

        const messageIds = conversation.messages.map(id => id.toString());
        if (result.modifiedCount > 0) {
            const senderSockets = userSocketMap.get(senderId.toString());
            senderSockets?.forEach(eachSocketId => {
                io.to(eachSocketId).emit("socketSetSeenByReceiverTrue", {
                    conversationId: conversation._id.toString(),
                    messageSenderId: senderId.toString(),
                    senderId: senderId.toString(),
                    eachSocketId,
                    messageIds,
                });
            });
        }

        res.status(200).json({ messageIds });
    } catch (error) {
        next(error)
    }
}


export const sendMessage:RequestHandler= async (req, res, next) => {
    const senderId = req.session.userId
    
    try {
        const { message, receiverId, messageTemporaryId } = req.body ?? {};
        if(!senderId){
            throw createHttpError(401, "User not authenticated")
        } 
        if (typeof message !== "string" || !message.trim() || message.length > 10000) {
            throw createHttpError(400,"sendMessage message eksik")
        } 
        if (typeof receiverId !== "string" || !isObjectIdOrHexString(receiverId) || receiverId.toLowerCase() === senderId.toString()) {
            throw createHttpError(400,"sendMessage receiverId eksik")
        } 
        if (typeof messageTemporaryId !== "string" || !messageTemporaryId || messageTemporaryId.length > 100) {
            throw createHttpError(400,"sendMessage messageTemporaryId eksik")
        } 
        
        if (!await UserModel.exists({ _id: receiverId })) throw createHttpError(404, "Receiver not found");

        let conversation = await ConversationModel.findOne({participants:{ $all: [senderId,receiverId]}})
        let startOfConversation = false
        if(!conversation){
            conversation = await ConversationModel.create({
                participants: [senderId, receiverId]
            })
            startOfConversation = true
        }

        const newMessage = new MessageModel({
            senderId:senderId,
            receiverId:receiverId,
            message:message,
            sent:true
        })

        if(newMessage){
            conversation.messages.push(newMessage._id)
        }

        await ConversationModel.db.transaction(async session => {
            await newMessage.save({ session });
            await conversation.save({ session });
        });

        const fetchedConversation = await ConversationModel.findById(conversation._id).populate({path:"messages",
        populate:[
            {path:"senderId", model: "User"},
            {path:"receiverId", model: "User"},
        ]
        }).populate("participants")

        const fetchedMessage = await MessageModel.findById(newMessage._id).populate("senderId").populate("receiverId")
        
        // const fetchedMessage = fetchedConversation?.messages.find(message => message._id.toString() === newMessage._id.toString())

        //Socket.emit kısmı
        const receiverSockets = userSocketMap.get(receiverId)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        function socketSendFirstMessage(fetchedMessage:any,fetchedConversation:any){
            if(receiverSockets){
                receiverSockets.forEach(eachSocketId =>{
                    io.to(eachSocketId).emit("socketSendFirstMessage",{
                        message:fetchedMessage,
                        conversation:fetchedConversation
                    })
                    io.to(eachSocketId).emit("newMessageNotification",{
                       
                    })
                })
            }
        }
        
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        function socketSendDefaultMessage(fetchedMessage:any,fetchedConversation:any){
            if(receiverSockets){
                receiverSockets.forEach(eachSocketId =>{
                    io.to(eachSocketId).emit("socketSendDefaultMessage",{
                        message:fetchedMessage,
                        conversation:fetchedConversation
                    })
                    io.to(eachSocketId).emit("newMessageNotification",{
                       
                    })
                })
            }
        }
        

        if(startOfConversation){
            socketSendFirstMessage(fetchedMessage,fetchedConversation)
            
            res.status(200).json({firstMessageCheck:true, fetchedConversation:fetchedConversation,fetchedMessage:fetchedMessage,messageTemporaryId:messageTemporaryId})
        }
        else{
            socketSendDefaultMessage(fetchedMessage,fetchedConversation)
            res.status(200).json({fetchedConversation:fetchedConversation, fetchedMessage:fetchedMessage,messageTemporaryId:messageTemporaryId})
        }
        
    } catch (error) {
        next(error)
    }
}




export const deleteAllConversationsAndMessages:RequestHandler= async(req,res,next)=>{  //Postman için tüm collection silme requesti, websitesinde yok
    try {
        Promise.all([await ConversationModel.deleteMany({}), await MessageModel.deleteMany({})]) 
        res.status(200).json(true)
    } catch (error) {
        next(error)
    }
}





