export interface User{
    username: string,
    email: string,
    emailVerified?: boolean,
    emailVerifiedAt?: string | null,
    _id: string
    online: boolean
    lastOnline: Date
    role:string
    writingTo:string
}
