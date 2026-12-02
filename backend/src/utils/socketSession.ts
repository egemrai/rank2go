import { Request } from "express";
import { Socket } from "socket.io";

export async function getSocketUserId(socket: Socket): Promise<string | undefined> {
    const request = socket.request as Request;
    try {
        await new Promise<void>((resolve, reject) => {
            request.session.reload(error => error ? reject(error) : resolve());
        });
        const expires = request.session.cookie.expires;
        if (expires && new Date(expires).getTime() <= Date.now()) return undefined;
        return request.session.userId?.toString();
    } catch {
        return undefined;
    }
}
