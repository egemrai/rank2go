import express from "express"
import * as chatController from "../controllers/chatC"
import { requireAdmin } from "../middleWare/requireAdmin";

const router= express.Router()


router.get("/fetchAllConversations/", chatController.fetchAllConversations)
router.post("/setSeenByReceiverTrue/", chatController.setSeenByReceiverTrue)


router.post("/sendMessage/", chatController.sendMessage)


router.delete(
    "/deleteAllConversationsAndMessages/",
    requireAdmin,
    chatController.deleteAllConversationsAndMessages
)
// router.post("/logout/", chatController.logout)

export default router
