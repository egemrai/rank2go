import { InferSchemaType, model, Schema } from "mongoose";


const userSchema = new Schema({
    username: {type: String, required: true, unique: true},
    emailKey: { type: String, select: false },
    emailVerifiedAt: { type: Date, default: null, select: false },
    authVersion: { type: Number, default: 0, select: false },
    credentialsChangedAt: { type: Date, select: false },
    password: {type: String, required: true, select: false},  //select false olunca find ile response ettiğinde,
    email: {type: String, required: true,unique: true, select: false},                    //false olan değerler görünmüyor, görünmesi için,
    online: {type: Boolean, default:false, required: true},                    //findbyid(dummy).select("email").exec() yapmak lazım
    lastOnline: {type: Date, default: Date.now,required: false},                    
    role: {type: String, default: 'user',required: true},                    
    writingTo: {type: String, default: null,required: false},                    
},{timestamps: true})                                                       

// Legacy accounts have no emailKey. New registrations and confirmed changes
// claim a canonical address through this unique index.
userSchema.index({ emailKey: 1 }, { unique: true, sparse: true });

type User = InferSchemaType<typeof userSchema>

export default model<User>("User", userSchema)
