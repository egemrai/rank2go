
import { Conversation, Message } from "../models/chat"

async function fetchData(input: RequestInfo, init?: RequestInit) {
    const response = await fetch(input, init)
    if(response.ok){
        return response
    }
    else{
        let errorMessage = "Request failed"
        try {  
              const errorBody= await response.json()
              errorMessage= errorBody.error || errorMessage 
        } catch{
            // ignore json parse error
        }
        throw new Error(errorMessage)
    } 
}

export async function fetchAllConversations(): Promise<Conversation[]> {
    const response =  await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/chat/fetchAllConversations`,{credentials: "include"})
    
    return response.json()
}

export interface SendMessageInput {
    message: string;
    receiverId: string;
    messageTemporaryId: string;
}

export interface SendMessageResponse {
    firstMessageCheck?: boolean;
    fetchedConversation: Conversation;
    fetchedMessage: Message;
    messageTemporaryId: string;
}

export async function sendMessage(credentials: SendMessageInput): Promise<SendMessageResponse> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
        const response = await fetchData(
            process.env.REACT_APP_BACKEND_URL + "/api/chat/sendMessage", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "include",
                body: JSON.stringify(credentials),
                signal: controller.signal,
            });
        return await response.json();
    } catch (error) {
        if (controller.signal.aborted) throw new Error("Gönderim onayı alınamadı. Tekrar deneyebilirsin.");
        throw error;
    } finally {
        clearTimeout(timeout);
    }
}

export async function setSeenByReceiverTrue(conversationId:string): Promise<{ messageIds: string[] }> {
    const response =  await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/chat/setSeenByReceiverTrue/?conversationId=` + conversationId,{
        method: "POST",
        credentials: "include",
    })
    return response.json()
}

  


