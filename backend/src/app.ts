import "dotenv/config"
import express, { Request, Response, NextFunction} from "express"
import morgan from "morgan"
import offerRoutes from "./routes/offersR"
import userRoutes from "./routes/usersR"
import categoryRoutes from "./routes/categoriesR"
import createOfferRoutes from "./routes/createEditOffersR"
import chatRoutes from "./routes/chatR"
import elasticSearchRoutes from "./routes/elasticSearchR"
import redisRoutes from "./routes/redisR"
import createHttpError from "http-errors"
import {isHttpError} from "http-errors"
import session from "express-session"
import MongoStore from "connect-mongo"
import env from "./utils/validateEnv"  // normalde env diye bir şey yok, validateEnvden process.env import edip adını env olarak kullandım
import cors from "cors"
// import { httpLogger } from "./middleWare/httpLogger"
import genReqId from "./middleWare/genReqId"
import rateLimitDefault from "./middleWare/rateLimitDefault"
import { csrfProtection } from "./middleWare/csrfProtection";
import { frontendOrigin } from "./utils/trustedOrigins";
import accountRoutes from "./routes/accountR";
import { validateAccountSession, requireVerifiedOperations } from "./middleWare/accountSecurity";
import mongoose from "mongoose";
import { redisClient } from "./redis/client";



const app = express()

app.set("trust proxy", env.TRUST_PROXY)

// Container readiness must not create sessions or consume API rate limits.
app.get("/healthz", (_req, res) => {
    const ready = mongoose.connection.readyState === 1 && redisClient.isReady;
    res.set("Cache-Control", "no-store");
    res.status(ready ? 200 : 503).json({ status: ready ? "ok" : "unavailable" });
});

//cors'u production kısmı için ihtiyaç var diye ekledim, denicem
app.use(cors({
  origin: [frontendOrigin],
  credentials: true
}))

app.use(csrfProtection);

app.use(morgan("dev"))
app.use(express.json()) // req.body parse etmek için gerekli
app.use(genReqId)
// app.use(httpLogger)



//export için session'ı ekstra yazdım ve app.use() içine Session olarak ekledim
export const Session = session({ 
    // name: "sid",
    secret:env.SESSION_SECRET,
    resave: false,              //Eğer oturumda bir değişiklik yoksa, her istekte veritabanına yazma yapılmaz. 
    saveUninitialized: false,
    // proxy: true,  // bunu nginx için sonradan ekledim.
    cookie: {
        maxAge: 720 * 60 * 60 * 1000,
        httpOnly: true,
        secure: env.NODE_ENV === "production",//process.env.NODE_ENV === "production",          //secure production ise true olması lazım,
        sameSite: env.NODE_ENV === "production" ? "none" : "lax",      //sameSite production ise bunun da none olması lazım
        // path: "/" // bunu nginx için sonradan ekledim.
    },
    rolling: true,              //her get,post,vs. requestlerde(sayfa yenileme gibi) session süresini yeniliyor
    store: MongoStore.create({
        mongoUrl: env.MONGO_CONNECTION_STRING
    }),
})

app.use(Session)
app.use(validateAccountSession)
app.use(requireVerifiedOperations)

app.use(rateLimitDefault)  //req.session kullanıldığı için sessiondan sonra yazmak lazım

app.use("/api/account", accountRoutes)
app.use("/api/offers", offerRoutes)

app.use("/api/category", categoryRoutes)

app.use("/api/users", userRoutes)

app.use("/api/createOffer", createOfferRoutes)

app.use("/api/chat", chatRoutes)

app.use("/api/elasticSearch", elasticSearchRoutes)

app.use("/api/redis", redisRoutes)


app.use((req, res, next) => {
    next(createHttpError(404, "endpoint not found"))
})

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((error: unknown, req: Request, res: Response, next: NextFunction) => {   //express error handler old. anlasın diye arg'ları düzgün ve aynı şekilde ver
    console.error(error);
    let errorMessage = "An unknown error occurred"
    let statusCode = 500;
    if(isHttpError(error)){
        statusCode = error.status;
        errorMessage = error.message;
    }
    res.status(statusCode).json({error: errorMessage});  //üstteki json içine object yazmamıştık çünkü array(notes) olunca otoatik hallediyor
});

export default app

