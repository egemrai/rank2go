import express from "express"
import * as userController from "../controllers/usersC"
import { ifAuthenticated } from "../middleWare/loginCheck"

const router= express.Router()

router.get("/", ifAuthenticated, userController.GetloggedInUser)

router.get("/fetchUsername", userController.fetchUsername)

router.get("/getloggedInUserId", userController.getloggedInUserId)
router.get("/fetchloggedInUser", userController.fetchloggedInUser)

router.get("/fetchUserIdByUsername", userController.fetchUserIdByUsername)

router.get("/fetchUser", userController.fetchUser)

router.post("/setWritingTo", userController.setWritingTo) //mesaj yazarken writingTo ayarlamak için

router.post("/signup/", userController.loginRateLimit, userController.SignUp)

router.post("/login/", userController.loginRateLimit ,userController.login) // brute force ve şifre denemeyi engellemek için redis ile loginRateLimit ekledim

router.post("/logout/", userController.logout)

export default router
