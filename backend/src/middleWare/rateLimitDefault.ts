import { RequestHandler } from "express"
import { redisClient as redis} from "../redis/client"

const rateLimitDefault:RequestHandler = async(req,res,next) =>{
    
    const isChat = req.path.includes('api/chat')

    const key = req.session.userId
        ? `rl:${isChat ? "chat" : "api"}:user:${req.session.userId}`
        : `rl:${isChat ? "chat" : "api"}:ip:${req.ip}`

    // console.log('request:ip:', req.ip)
    // console.log('request:userId:', req.session.userId)
    // console.log('request:path:', req.path)

    if(req.session.userId?.toString() === '677c7f02b25caa6e2121b516' || req.ip === '::1'){
        next()
        return
    }

    const limit = isChat ? 10 : 100
    const time = isChat ? 5 : 60

    //other requests rate limit
    const attempts = await redis.incr(key)
    if(attempts === 1){
        await redis.expire(key, time)
    }
    if(attempts > limit){
        res.status(429).json({
            error: "Too many attempts"
        })
        return
    }

    next()
}

export default rateLimitDefault