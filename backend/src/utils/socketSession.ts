import { Request } from "express";
import { Socket } from "socket.io";
import UserModel from "../models/user";

export async function getSocketUserId(socket: Socket): Promise<string | undefined> {
    const request = socket.request as Request;
    try {
        await new Promise<void>((resolve, reject) => {
            request.session.reload(error => error ? reject(error) : resolve());
        });
        const expires = request.session.cookie.expires;
        if (expires && new Date(expires).getTime() <= Date.now()) return undefined;
        if (!request.session.userId) return undefined;
        const user = await UserModel.findById(request.session.userId).select("+authVersion").lean();
        if (!user || (user.authVersion ?? 0) !== (request.session.authVersion ?? 0)) return undefined;
        return request.session.userId.toString();
    } catch {
        return undefined;
    }
}
