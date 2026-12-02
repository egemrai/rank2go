import { RequestHandler } from "express"
// import { offerQueue } from "../jobs/queue/offer"
import redisQueueMap from "../utils/redisQueueMap"
import createHttpError from "http-errors"
import logger from "../logger"

interface getDLQJobsBody{
    queueName: string
}
export const getDLQJobs:RequestHandler<unknown,unknown,getDLQJobsBody,unknown> = async (req,res,next)=>{
    try {
        const queueName = req.body?.queueName;
        if (typeof queueName !== "string" || !Object.prototype.hasOwnProperty.call(redisQueueMap, queueName)) {
            throw createHttpError(400, "Invalid queue");
        }
        const queue = redisQueueMap[queueName]

        if(!queue) throw createHttpError(500, 'Queue unavailable')

        const failedJobs = await queue.getFailed()

        failedJobs.forEach(job => {
            logger.info({
                id: job.id,
                name: job.name,
                reason: job.failedReason,
                attemptsMade: job.attemptsMade
            })
        })

        res.send(true)


    } catch (error) {
        next(error)
    }
}