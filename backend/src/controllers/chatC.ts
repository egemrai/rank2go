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
            const senderSockets = [...(userSocketMap.get(senderId.toString()) ?? []), ...(userSocketMap.get(receiverId.toString()) ?? [])];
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


export const sendMessage: RequestHandler = async (req, res, next) => {
    try {
        if (!req.session.userId) throw createHttpError(401, "User not authenticated");
        const senderId = req.session.userId.toString().toLowerCase();
        const { message, receiverId: rawReceiverId, messageTemporaryId } = req.body ?? {};
        if (typeof message !== "string" || !message.trim() || message.length > 10000) {
            throw createHttpError(400, "Invalid message");
        }
        if (typeof rawReceiverId !== "string" || !isObjectIdOrHexString(rawReceiverId)) {
            throw createHttpError(400, "Invalid receiver ID");
        }
        const receiverId = rawReceiverId.toLowerCase();
        if (receiverId === senderId) throw createHttpError(400, "Invalid receiver ID");
        if (typeof messageTemporaryId !== "string" || !messageTemporaryId.trim() || messageTemporaryId.length > 100) {
            throw createHttpError(400, "Invalid message ID");
        }
        if (!await UserModel.exists({ _id: receiverId })) throw createHttpError(404, "Receiver not found");
        const participantKey = [senderId, receiverId].sort().join(":");

        // Transaction retries recreate the documents from the current database snapshot.
        // A concurrent first message can lose the unique-key race: retry the whole transaction.
        async function persistMessage() {
            for (let attempt = 0; ; attempt++) {
                try {
                    return await ConversationModel.db.transaction(async session => {
                        const existing = await MessageModel.findOne({ senderId, clientMessageId: messageTemporaryId }).session(session);
                        if (existing) {
                            if (existing.receiverId.toString() !== receiverId || existing.message !== message) {
                                throw createHttpError(409, "Message ID already used for a different message");
                            }
                            const conversation = await ConversationModel.findOne({ messages: existing._id, participants: senderId }).session(session);
                            if (!conversation) throw createHttpError(409, "Message conversation not found");
                            return { conversationId: conversation._id, messageId: existing._id, firstMessageCheck: false, created: false };
                        }
                        const participants = { $all: [senderId, receiverId], $size: 2 };
                        let conversation = await ConversationModel.findOne({ participants }).sort({ createdAt: 1, _id: 1 }).session(session);
                        const firstMessageCheck = !conversation;
                        if (!conversation) conversation = new ConversationModel({ participants: [senderId, receiverId], participantKey });
                        conversation.participantKey = participantKey;
                        const newMessage = new MessageModel({ senderId, receiverId, message, clientMessageId: messageTemporaryId, sent: true });
                        await newMessage.save({ session });
                        conversation.messages.push(newMessage._id);
                        await conversation.save({ session });
                        return { conversationId: conversation._id, messageId: newMessage._id, firstMessageCheck, created: true };
                    });
                } catch (error) {
                    if (attempt >= 2 || !(error && typeof error === "object" && "code" in error && error.code === 11000)) throw error;
                }
            }
        }
        const result = await persistMessage();
        if (!result) throw createHttpError(500, "Message could not be saved");
        const fetchedConversation = await ConversationModel.findById(result.conversationId).populate({
            path: "messages", populate: [{ path: "senderId", model: "User" }, { path: "receiverId", model: "User" }],
        }).populate("participants");
        const fetchedMessage = await MessageModel.findById(result.messageId).populate("senderId").populate("receiverId");
        if (result.created) {
            const event = result.firstMessageCheck ? "socketSendFirstMessage" : "socketSendDefaultMessage";
            // The sender's other tabs also need the committed message. Clients deduplicate by ID.
            for (const userId of [receiverId, senderId]) {
                userSocketMap.get(userId)?.forEach(socketId => {
                    io.to(socketId).emit(event, { message: fetchedMessage, conversation: fetchedConversation, messageTemporaryId });
                    if (userId === receiverId) io.to(socketId).emit("newMessageNotification", { messageId: result.messageId.toString() });
                });
            }
        }
        res.status(200).json({ firstMessageCheck: result.firstMessageCheck, fetchedConversation, fetchedMessage, messageTemporaryId });
    } catch (error) {
        next(error);
    }
};

export const deleteAllConversationsAndMessages:RequestHandler= async(req,res,next)=>{  //Postman için tüm collection silme requesti, websitesinde yok
    try {
        await ConversationModel.db.transaction(async session => {
            await ConversationModel.deleteMany({}, { session });
            await MessageModel.deleteMany({}, { session });
        });
        res.status(200).json(true)
    } catch (error) {
        next(error)
    }
}





