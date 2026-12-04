import mongoose from "mongoose"
import app from "./app"
import env from "./utils/validateEnv"
import http from "http";
import { Server } from "socket.io";
import { Socket } from "socket.io";
import { ExtendedError } from "socket.io"  // "socket.io/dist/namespace"
import { Session } from "./app";
import { connectRedis } from "./redis/client";
import UserModel from "./models/user";
import { frontendOrigin, trustedOrigins } from "./utils/trustedOrigins";
import { getSocketUserId } from "./utils/socketSession";
import { Conversation, Message } from "./models/chat";
import SearchSync from "./models/searchSync";
import { consumeRateLimit } from "./utils/rateLimit";
import AccountTokenModel from "./models/accountToken";
import AccountMailModel from "./models/accountMail";
import { startAccountMailWorker } from "./jobs/accountMail";

const port = env.PORT

const server = http.createServer(app);



export const io = new Server(server, {
    cors: {
        origin: frontendOrigin,
        credentials: true,
    },
    transports: ["websocket"], // digital oceanda socket.io çalışmıyor diye bunu ekledim ;frontendde önceden varmış zaten
    allowRequest: (request, callback) => {
        const origin = request.headers.origin;
        callback(null, typeof origin === "string" && trustedOrigins.has(origin));
    },
});

export const userSocketMap = new Map<string, string[]>();
const presenceWrites = new Map<string, Promise<void>>();

function savePresence(userId: string, online: boolean) {
    const changes = online
        ? { online: true }
        : { online: false, lastOnline: new Date(), writingTo: null };

    const previous = presenceWrites.get(userId) ?? Promise.resolve();
    const pending = previous
        .then(async () => {
            await UserModel.updateOne(
                { _id: userId },
                { $set: changes }
            ).exec();
            const conversations = await Conversation.find({ participants: userId }).select("participants").lean().exec();
            const contacts = new Set(conversations.flatMap(conversation => conversation.participants.map(id => id.toString())));
            for (const contact of contacts) {
                const sockets = userSocketMap.get(contact);
                if (sockets?.length) io.to(sockets).emit("socketUserPresence", { userId, ...changes });
            }
        })
        .catch(error => {
            console.error("Presence update failed", error);
        });

    presenceWrites.set(userId, pending);
    void pending.then(() => {
        if (presenceWrites.get(userId) === pending) {
            presenceWrites.delete(userId);
        }
    });
}

mongoose.connect(env.MONGO_CONNECTION_STRING)
    .then(async () => {
        console.log("mongoose connected")

        await connectRedis()    // redis connect kısmı
        await SearchSync.init();
        await Conversation.init();
        await Message.init();
        await UserModel.init();
        await AccountTokenModel.init();
        await AccountMailModel.init();

        // The socket map belongs to this single backend process.
        // Clear online flags left behind by a previous process before accepting connections.
        await UserModel.updateMany(
            { online: true },
            { $set: { online: false, lastOnline: new Date(), writingTo: null } }
        ).exec();

        const stopAccountMail = startAccountMailWorker();
        server.once("close", stopAccountMail);
        server.listen(port, () => {
            console.log("server running on port:" + port)
        })
    })
    .catch(console.error)


// eslint-disable-next-line @typescript-eslint/no-explicit-any
io.engine.use(Session as any)

// Socket.io middleware
io.use((socket: Socket, next: (err?: ExtendedError) => void) => {
    void getSocketUserId(socket).then(userId => {
        if (!userId || userId !== socket.handshake.auth.userId) {
            next(new Error("Authentication failed"));
            return;
        }
        socket.data.userId = userId;
        next();
    }).catch(() => next(new Error("Authentication failed")));
});

io.on("connection", (socket) => {

    const userId: string = socket.data.userId;
    console.log("Yeni kullanıcı bağlandı:", socket.id, " userId:", userId);


    const oldSockets = userSocketMap.get(userId) || []

    userSocketMap.set(userId, [...oldSockets, socket.id])
    savePresence(userId, true);

    // Recheck the stored session for incoming events and long-lived idle sockets.
    socket.use((_packet, next) => {
        void consumeRateLimit(`rl:socket:user:${userId}`, 10, 5).then(async result => {
            if (!result.allowed) {
                socket.disconnect(true);
                next(new Error("Too many events"));
                return;
            }
            const currentUserId = await getSocketUserId(socket);
            if (currentUserId !== userId) {
                socket.disconnect(true);
                next(new Error("Session expired"));
                return;
            }
            next();
        }).catch(() => { socket.disconnect(true); next(new Error("Session unavailable")); });
    });
    socket.on("error", () => {});
    let checkingSession = false;
    const sessionTimer = setInterval(() => {
        if (checkingSession || !socket.connected) return;
        checkingSession = true;
        void getSocketUserId(socket).then(currentUserId => {
            if (currentUserId !== userId) socket.disconnect(true);
        }).finally(() => { checkingSession = false; });
    }, 30_000);
    sessionTimer.unref();

    socket.on("test", async (payload) => {
        try {
            if (!await UserModel.exists({ _id: userId, emailVerifiedAt: { $ne: null } })) return;
            if (!payload || typeof payload.targetUserId !== "string" ||
                !mongoose.isObjectIdOrHexString(payload.targetUserId) ||
                typeof payload.message !== "string" || !payload.message.trim() || payload.message.length > 2000) return;
            const { targetUserId, message } = payload;
            const allowed = await Conversation.exists({ participants: { $all: [userId, targetUserId] } });
            if (!allowed || !socket.connected) return;
            const receiverSockets = userSocketMap.get(targetUserId.toLowerCase());
            if (receiverSockets) io.to(receiverSockets).emit("serverdanMesaj", { from: userId, message });
        } catch {
            socket.emit("operationError", { message: "Message unavailable" });
        }
    });

    socket.on("disconnect", () => {
        clearInterval(sessionTimer);
        console.log("Kullanıcı ayrıldı:", socket.id);
        const remainingSockets = (userSocketMap.get(userId) ?? [])
            .filter(id => id !== socket.id);

        if (remainingSockets.length > 0) {
            userSocketMap.set(userId, remainingSockets);
        } else {
            userSocketMap.delete(userId);
        }

        savePresence(userId, remainingSockets.length > 0);
    });
});
