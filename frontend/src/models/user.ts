export interface User{
    username: string,
    email: string,
    _id: string
    online: boolean
    lastOnline: Date
    role:string
    writingTo:string
}