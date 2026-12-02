import { Request, RequestHandler } from "express"
import createHttpError from "http-errors"
import UserModel from "../models/user"
import { isObjectIdOrHexString, Types } from "mongoose";
import { Conversation as ConversationModel } from "../models/chat";
import bcrypt from "bcrypt"
import { io } from "../server"
import { userSocketMap } from "../server"
import { consumeRateLimit } from "../utils/rateLimit";
import env from "../utils/validateEnv";

async function establishUserSession(
    req: Pick<Request, "session">,
    userId: Types.ObjectId,
): Promise<void> {
    // Rotate the session ID before attaching the authenticated user.
    await new Promise<void>((resolve, reject) => {
        req.session.regenerate(error => {
            if (error) {
                reject(error);
                return;
            }

            resolve();
        });
    });

    req.session.userId = userId;

    // Send a successful response only after the session has been persisted.
    await new Promise<void>((resolve, reject) => {
        req.session.save(error => {
            if (error) {
                // Do not let the error response persist a failed login session.
                req.session.destroy(() => reject(error));
                return;
            }

            resolve();
        });
    });
}

function toAuthenticatedUserResponse(user: InstanceType<typeof UserModel>) {
    return {
        _id: user._id,
        username: user.username,
        email: user.email,
        online: user.online,
        lastOnline: user.lastOnline,
        role: user.role,
        writingTo: user.writingTo,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
    }
}


export const GetloggedInUser: RequestHandler = async (req, res, next) => {
    const userId= req.session.userId
    
    try {
        if(!userId){
            throw createHttpError(401, "User not authenticated")
        }    
        const loggedInUser = await UserModel.findById(userId).select("email username role").exec()

        if(!loggedInUser){
            throw createHttpError(404, "user yok")
        }  
            
        res.status(200).json(loggedInUser)

    } catch (error) {
        next (error)
    }
}

interface signUpBody{
    username: string,
    email: string,
    password: string
}

export const SignUp:RequestHandler<unknown, unknown, signUpBody, unknown> = async(req, res, next) => {
    try {
        const { username, email, password: passwordRaw } = req.body ?? {};
        if (typeof username !== "string" || !username.trim() || username.length > 100 ||
            typeof email !== "string" || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
            typeof passwordRaw !== "string" || !passwordRaw || Buffer.byteLength(passwordRaw, "utf8") > 72) {
            throw createHttpError(400, "Invalid username, email or password")
        }
        
        const takenUsername= await UserModel.findOne({username: username}).exec()
        if(takenUsername){
            throw createHttpError(409,"username already taken")
        }

        const takenEmail= await UserModel.findOne({email: email}).exec()
        if(takenEmail){
            throw createHttpError(409, "email already taken")
        }

        const hashedPassword= await bcrypt.hash(passwordRaw,10)

        const newUser= await UserModel.create({
            username: username,
            email: email,
            password: hashedPassword
        })

        await establishUserSession(req, newUser._id)
        
        res.status(200).json(toAuthenticatedUserResponse(newUser))


    } catch (error) {
        if (error && typeof error === "object" && "code" in error && error.code === 11000) {
            next(createHttpError(409, "Username or email already taken"));
            return;
        }
        next(error)
    }
}

interface loginBody{
    username: string,
    password: string
}

export const login:RequestHandler<unknown, unknown, loginBody, unknown>= async(req, res, next) => {
    try {
        const { username, password } = req.body ?? {};
        if (typeof username !== "string" || !username.trim() || username.length > 100 ||
            typeof password !== "string" || !password || Buffer.byteLength(password, "utf8") > 72) {
            throw createHttpError(400, "Invalid username or password")
        }
        const user= await UserModel.findOne({username: username}).select("+password +email").exec()

        if(!user){
            throw createHttpError(400, "invalid credentials")
        }
        const passwordMatch = await bcrypt.compare(password, user.password)

        if(!passwordMatch){
            throw createHttpError(400, "invalid credentials")
        }
        
        await establishUserSession(req, user._id)
        res.status(200).json(toAuthenticatedUserResponse(user))

    } catch (error) {
        next(error)
    }
}

//redis login-try limit kısmı
export const loginRateLimit: RequestHandler = async (req, res, next) => {
    try {
        const action = req.path.toLowerCase().includes("signup") ? "signup" : "login";
        const result = await consumeRateLimit(`auth:${action}:ip:${req.ip}`, 5, 15 * 60);
        if (!result.allowed) {
            res.setHeader("Retry-After", result.retryAfter);
            res.status(429).json({ error: "Too many authentication attempts" });
            return;
        }
        next();
    } catch {
        next(createHttpError(503, "Authentication temporarily unavailable"));
    }
};

export const logout: RequestHandler = (req, res, next) => {
    const sessionId = req.sessionID;

    req.session.destroy(error => {
        if (error) {
            next(error);
            return;
        }

        // Close every open connection belonging to the session being logged out.
        for (const socket of io.of("/").sockets.values()) {
            const socketRequest = socket.request as Request;

            if (socketRequest.sessionID === sessionId) {
                socket.disconnect(true);
            }
        }

        res.clearCookie("connect.sid", {
            path: "/",
            httpOnly: true,
            secure: env.NODE_ENV === "production",
            sameSite: env.NODE_ENV === "production" ? "none" : "lax",
        });

        res.sendStatus(200);
    });
};

interface fetchUsernameQuery{
    _id:string
}
export const fetchUsername: RequestHandler<unknown,unknown,unknown,fetchUsernameQuery> = async(req,res,next)=>{
    const _id = req.query._id
    try {
        if (typeof _id !== "string" || !isObjectIdOrHexString(_id)) throw createHttpError(400, "Invalid user ID");
        const response = await UserModel.findById(_id).select("username")
        res.status(200).json(response)
    } catch (error) {
        next(error)
    }
}

export const getloggedInUserId:RequestHandler = async(req,res,next)=>{
    const userId = req.session.userId
    try {
        if (!userId) throw createHttpError(401, "User not authenticated");
        res.status(200).json(userId)
    } catch (error) {
        next(error)
    }
}

export const fetchloggedInUser:RequestHandler = async(req,res,next)=>{
    const userId = req.session.userId 
    try {
        if (!userId) throw createHttpError(401, "User not authenticated");
        const response = await UserModel.findById(userId)
        res.status(200).json(response)
    } catch (error) {
        next(error)
    }
}

interface fetchUserIdByUsernameURL{
    username:string
}
export const fetchUserIdByUsername:RequestHandler<unknown,unknown,unknown,fetchUserIdByUsernameURL> = async(req,res,next)=>{
    const username = req.query.username
    try {
        if (typeof username !== "string" || !username.trim() || username.length > 100) {
            throw createHttpError(400, "Invalid username")
        }
        const response = await UserModel.findOne({username:username}).select("_id createdAt")
        if (!response) throw createHttpError(404, "User not found");
        const month = response.createdAt.getMonth()
        const fullYear = response?.createdAt.getFullYear()
        const ege = {id:response?._id,
                    month:month,
                    fullYear: fullYear
        }
        
        res.status(200).json(ege)
    } catch (error) {
        next(error)
    }
}

interface fetchUserQuery{
    _id:string
}
export const fetchUser: RequestHandler<unknown,unknown,unknown,fetchUserQuery> = async(req,res,next)=>{
    const _id = req.query._id
    try {
        if (typeof _id !== "string" || !isObjectIdOrHexString(_id)) {
            throw createHttpError(400, "Invalid user ID");
        }
        const response = await UserModel.findById(_id)
        res.status(200).json(response)
    } catch (error) {
        next(error)
    }
}


interface setWritingToQuery{
    _id:string
    toNullCheck:string
    selectedConversationId:string
}
export const setWritingTo: RequestHandler<unknown,unknown,unknown,setWritingToQuery> = async(req,res,next)=>{
    const receiverId = typeof req.query._id === "string" ? req.query._id.toLowerCase() : req.query._id
    const toNullCheck = req.query.toNullCheck
    const selectedConversationId = req.query.selectedConversationId
    const senderId = req.session.userId
    try {
        if (!senderId) {
            throw createHttpError(401, "User not authenticated");
        }

        if (
            typeof receiverId !== "string" ||
            !isObjectIdOrHexString(receiverId) ||
            typeof selectedConversationId !== "string" ||
            !isObjectIdOrHexString(selectedConversationId)
        ) {
            throw createHttpError(400, "Invalid user or conversation ID");
        }

        if (toNullCheck !== "true" && toNullCheck !== "false") {
            throw createHttpError(400, "Invalid typing state");
        }

        if (senderId.toString() === receiverId) {
            throw createHttpError(400, "Invalid receiver");
        }

        const conversation = await ConversationModel.exists({
            _id: selectedConversationId,
            participants: { $all: [senderId, receiverId] },
        });

        if (!conversation) {
            throw createHttpError(404, "Conversation not found");
        }

        const response = await UserModel.findById(senderId)
        if(!response){
            throw createHttpError(400,"setWritingTo missing response")
        }

        //Socket.emit kısmı
        const receiverSockets = userSocketMap.get(receiverId.toString())
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        function socketSetWritingTo(receiver:any, toNullCheck:boolean){
            if(receiverSockets){
                receiverSockets.forEach(eachSocketId =>{
                    io.to(eachSocketId).emit("socketSetWritingTo",{
                        writingToUser:receiver,
                        senderId:senderId,
                        toNullCheck:toNullCheck,
                        selectedConversationId:selectedConversationId
                    })
                })
            }
        }

        
        if(toNullCheck=== "true"){
            response.writingTo = null
            await response.save()
            socketSetWritingTo(response,true)
        }
        else{
            response.writingTo = receiverId
            await response.save()
            socketSetWritingTo(response,false)
        }

        
        
        res.status(200).json(response)
    } catch (error) {
        next(error)
    }
}
