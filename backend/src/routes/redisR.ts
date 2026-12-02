import express from "express"
import * as RedisController from "../controllers/redisC"
import { requireAdmin } from "../middleWare/requireAdmin";

const router = express.Router();

router.post("/getDLQJobs", requireAdmin, RedisController.getDLQJobs)





export default router
