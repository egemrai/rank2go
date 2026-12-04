import { Router } from "express";
import * as controller from "../controllers/accountC";
import { ifAuthenticated } from "../middleWare/loginCheck";
import { accountRateLimit } from "../middleWare/accountSecurity";

const router = Router();
router.use((_req, res, next) => { res.setHeader("Cache-Control", "no-store"); next(); });
router.get("/", ifAuthenticated, controller.getAccount);
router.post("/verify-email", accountRateLimit, ifAuthenticated, controller.requestVerification);
router.post("/forgot-password", accountRateLimit, controller.forgotPassword);
router.post("/change-email", accountRateLimit, ifAuthenticated, controller.requestEmailChange);
router.post("/change-password", accountRateLimit, ifAuthenticated, controller.changePassword);
router.post("/complete-action", accountRateLimit, controller.completeAction);
router.post("/action-details", accountRateLimit, controller.actionDetails);
export default router;
