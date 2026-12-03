import { useLocation } from "react-router-dom";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Form } from "react-bootstrap";
import * as chat_api from "../../network/chat_api";
import * as offers_api from "../../network/offers_api";
import style from "../../styles/ChatPage.module.css";
import { Conversation, Message } from "../../models/chat";
import { User } from "../../models/user";

interface ChatPageProps {
    socket: any;
    socketMessageCount: (param?: number) => void;
}

interface OutgoingMessage {
    input: chat_api.SendMessageInput;
    temporary: Message;
    status: "queued" | "sending" | "failed";
    error?: string;
}

// HTTP acknowledgements, socket events and reconnect snapshots may contain the same message.
function mergeConversation(list: Conversation[], incoming: Conversation, temporaryId?: string): Conversation[] {
    const previous = list.find(item => item._id === incoming._id);
    const messages = new Map<string, Message>();
    for (const message of [...(previous?.messages ?? []), ...incoming.messages]) {
        if (message._id === temporaryId) continue;
        const old = messages.get(message._id);
        messages.set(message._id, { ...message, seenByReceiver: message.seenByReceiver || !!old?.seenByReceiver });
    }
    const merged = { ...incoming, messages: [...messages.values()].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) };
    return previous ? list.map(item => item._id === incoming._id ? merged : item) : [...list, merged];
}

function lastSeen(user: User) {
    const seconds = Math.max(0, Math.floor((Date.now() - new Date(user.lastOnline).getTime()) / 1000));
    for (const [size, unit] of [[31536000, "year"], [2592000, "month"], [86400, "day"], [3600, "hour"], [60, "minute"]] as const) {
        if (seconds >= size) return `${Math.floor(seconds / size)} ${unit}(s) ago`;
    }
    return Number.isFinite(seconds) ? `${seconds} second(s) ago` : "offline";
}

const ChatPage = ({ socket, socketMessageCount }: ChatPageProps) => {
    const location = useLocation();
    const requestedReceiverId = (location.state as { chatReceiverId?: string } | null)?.chatReceiverId;
    const [sender, setSender] = useState<User>();
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [selectedId, setSelectedId] = useState<string>();
    const [directReceiver, setDirectReceiver] = useState<User | null>(null);
    const [draft, setDraft] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [outbox, setOutbox] = useState<OutgoingMessage[]>([]);
    const outboxRef = useRef<OutgoingMessage[]>([]);
    const processingOutbox = useRef(false);
    const localMessageTimes = useRef(new Map<string, string>());
    const mounted = useRef(false);
    const readInFlight = useRef(new Set<string>());
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const typing = useRef<{ receiverId: string; conversationId: string } | null>(null);
    const typingTimer = useRef<ReturnType<typeof setTimeout>>();
    const typingQueue = useRef<Promise<unknown>>(Promise.resolve());
    const selected = useMemo(() => selectedId
        ? conversations.find(item => item._id === selectedId)
        : directReceiver && conversations.find(item => item.participants.some(user => user._id === directReceiver._id)),
        [conversations, selectedId, directReceiver]);
    const receiver = selected?.participants.find(user => user._id !== sender?._id) ?? directReceiver;
    const visibleMessages: (Message & { outgoing?: OutgoingMessage })[] = [
        ...(selected?.messages ?? []),
        ...outbox.filter(item => item.temporary.senderId._id === sender?._id && item.input.receiverId === receiver?._id)
            .map(item => ({ ...item.temporary, outgoing: item })),
    ].sort((a, b) => {
        const time = (message: Message) => localMessageTimes.current.get(message.clientMessageId ?? "") ?? message.createdAt;
        return new Date(time(a)).getTime() - new Date(time(b)).getTime();
    });

    const updateOutbox = useCallback((update: (items: OutgoingMessage[]) => OutgoingMessage[]) => {
        outboxRef.current = update(outboxRef.current);
        if (mounted.current) setOutbox(outboxRef.current);
    }, []);

    const reconcileConversation = useCallback((conversation: Conversation, temporaryId?: string) => {
        setConversations(previous => mergeConversation(previous, conversation));
        // A socket event or reconnect snapshot can confirm a message even if its HTTP reply was lost.
        updateOutbox(items => items.filter(item => item.input.messageTemporaryId !== temporaryId &&
            !conversation.messages.some(message => message.senderId._id === item.temporary.senderId._id &&
                message.clientMessageId === item.input.messageTemporaryId)));
    }, [updateOutbox]);

    const processOutbox = useCallback(async () => {
        if (processingOutbox.current) return;
        processingOutbox.current = true;
        try {
            while (mounted.current) {
                // A failed message pauses later messages to the same person, preserving their order.
                const next = outboxRef.current.find((item, index, items) => item.status === "queued" &&
                    !items.slice(0, index).some(earlier => earlier.input.receiverId === item.input.receiverId && earlier.status === "failed"));
                if (!next) break;
                const id = next.input.messageTemporaryId;
                updateOutbox(items => items.map(item => item.input.messageTemporaryId === id ? { ...item, status: "sending" } : item));
                try {
                    const response = await chat_api.sendMessage(next.input);
                    if (!mounted.current) return;
                    reconcileConversation({
                        ...response.fetchedConversation,
                        messages: [...response.fetchedConversation.messages, response.fetchedMessage],
                    }, id);
                } catch (err) {
                    if (!mounted.current) return;
                    updateOutbox(items => items.map(item => item.input.messageTemporaryId === id ? {
                        ...item, status: "failed", error: err instanceof Error ? err.message : "Mesaj gönderilemedi.",
                    } : item));
                }
            }
        } finally {
            processingOutbox.current = false;
        }
    }, [reconcileConversation, updateOutbox]);

    const stopTyping = useCallback(() => {
        if (typingTimer.current) clearTimeout(typingTimer.current);
        const active = typing.current;
        typing.current = null;
        if (active) typingQueue.current = typingQueue.current.catch(() => {}).then(() =>
            offers_api.setWritingTo(active.receiverId, true, active.conversationId)).catch(() => {});
    }, []);

    useEffect(() => {
        mounted.current = true;
        const previousBackground = document.body.style.backgroundColor;
        document.body.style.backgroundColor = "#121212";
        let active = true;
        let revision = 0;
        const refresh = async () => {
            const request = ++revision;
            try {
                const [user, fetched] = await Promise.all([offers_api.fetchloggedInUser(), chat_api.fetchAllConversations()]);
                if (!active || request !== revision) return;
                setSender(user);
                fetched.forEach(item => reconcileConversation(item));
                setError("");
            } catch (err) {
                if (active && request === revision) setError(err instanceof Error ? err.message : "Mesajlar yüklenemedi.");
            } finally {
                if (active && request === revision) setLoading(false);
            }
        };
        void refresh();
        socket?.on("connect", refresh);
        return () => {
            active = false;
            mounted.current = false;
            stopTyping();
            socket?.off("connect", refresh);
            document.body.style.backgroundColor = previousBackground;
        };
    }, [socket, stopTyping, reconcileConversation]);

    useEffect(() => { void processOutbox(); }, [outbox, processOutbox]);

    // Resolve direct links only after both the user and conversation list are ready.
    useEffect(() => {
        if (loading || !sender) return;
        let active = true;
        setDirectReceiver(null);
        setSelectedId(undefined);
        setDraft("");
        if (!requestedReceiverId || requestedReceiverId === sender._id) return;
        const existing = conversations.find(item => item.participants.some(user => user._id === requestedReceiverId));
        if (existing) setSelectedId(existing._id);
        else void offers_api.fetchUser(requestedReceiverId).then(user => {
            if (active) {
                if (user) setDirectReceiver(user);
                else setError("Kullanıcı bulunamadı.");
            }
        }).catch(err => { if (active) setError(String(err)); });
        return () => { active = false; };
        // Conversation updates must not change the user's current selection or draft.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [requestedReceiverId, loading, sender?._id, location.key]);

    useEffect(() => {
        const receive = (data: { conversation: Conversation; message: Message; messageTemporaryId?: string }) => {
            reconcileConversation({
                ...data.conversation, messages: [...data.conversation.messages, data.message],
            }, data.message.senderId._id === sender?._id ? data.messageTemporaryId : undefined);
        };
        const receipt = (data: { conversationId: string; messageSenderId: string; messageIds: string[] }) => {
            const ids = new Set(data.messageIds);
            setConversations(previous => previous.map(item => item._id === data.conversationId ? {
                ...item, messages: item.messages.map(message => ids.has(message._id) && message.senderId._id === data.messageSenderId
                    ? { ...message, seenByReceiver: true } : message),
            } : item));
        };
        const writing = (data: { senderId: string; selectedConversationId: string; writingToUser: User }) => {
            setConversations(previous => previous.map(item => item._id === data.selectedConversationId ? {
                ...item, participants: item.participants.map(user => user._id === data.senderId ? data.writingToUser : user),
            } : item));
        };
        const presence = (data: { userId: string; online: boolean; lastOnline?: Date; writingTo?: string }) => {
            const update = (user: User) => user._id === data.userId ? { ...user, ...data } : user;
            setConversations(previous => previous.map(item => ({ ...item, participants: item.participants.map(update) })));
            setDirectReceiver(previous => previous ? update(previous) : null);
        };
        socket?.on("socketSendFirstMessage", receive);
        socket?.on("socketSendDefaultMessage", receive);
        socket?.on("socketSetSeenByReceiverTrue", receipt);
        socket?.on("socketSetWritingTo", writing);
        socket?.on("socketUserPresence", presence);
        return () => {
            socket?.off("socketSendFirstMessage", receive);
            socket?.off("socketSendDefaultMessage", receive);
            socket?.off("socketSetSeenByReceiverTrue", receipt);
            socket?.off("socketSetWritingTo", writing);
            socket?.off("socketUserPresence", presence);
        };
    }, [socket, sender?._id, reconcileConversation]);

    useEffect(() => {
        const markRead = async () => {
            if (!selected || !sender || document.visibilityState === "hidden" || readInFlight.current.has(selected._id) ||
                !selected.messages.some(message => message.receiverId._id === sender._id && !message.seenByReceiver)) return;
            readInFlight.current.add(selected._id);
            try {
                const receipt = await chat_api.setSeenByReceiverTrue(selected._id);
                if (!mounted.current) return;
                const ids = new Set(receipt.messageIds);
                setConversations(previous => previous.map(item => item._id === selected._id ? {
                    ...item, messages: item.messages.map(message => ids.has(message._id) && message.receiverId._id === sender._id
                        ? { ...message, seenByReceiver: true } : message),
                } : item));
                socketMessageCount();
            } catch (err) {
                if (mounted.current) setError(err instanceof Error ? err.message : "Okundu bilgisi kaydedilemedi.");
            } finally {
                readInFlight.current.delete(selected._id);
            }
        };
        void markRead();
        document.addEventListener("visibilitychange", markRead);
        return () => document.removeEventListener("visibilitychange", markRead);
    }, [selected, sender, socketMessageCount]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView?.({ behavior: "auto" });
    }, [selected?._id, visibleMessages.length]);
    useEffect(() => stopTyping, [selected?._id, stopTyping]);

    function handleTyping(value: string) {
        setDraft(value);
        if (!value.trim() || !receiver || !selected) { stopTyping(); return; }
        if (!typing.current) {
            const active = { receiverId: receiver._id, conversationId: selected._id };
            typing.current = active;
            typingQueue.current = typingQueue.current.catch(() => {}).then(() =>
                offers_api.setWritingTo(active.receiverId, false, active.conversationId)).catch(() => {});
        }
        if (typingTimer.current) clearTimeout(typingTimer.current);
        typingTimer.current = setTimeout(stopTyping, 1500);
    }

    function sendMessage(event: FormEvent) {
        event.preventDefault();
        if (!sender || !receiver || !draft.trim()) return;
        const messageTemporaryId = crypto.randomUUID();
        const timestamp = new Date().toISOString();
        const temporary: Message = {
            _id: messageTemporaryId, clientMessageId: messageTemporaryId, senderId: sender, receiverId: receiver,
            message: draft, sent: false, seenByReceiver: false, createdAt: timestamp, updatedAt: timestamp,
        };
        localMessageTimes.current.set(messageTemporaryId, timestamp);
        updateOutbox(items => [...items, {
            input: { message: draft, receiverId: receiver._id, messageTemporaryId }, temporary, status: "queued",
        }]);
        setDraft("");
        setError("");
        stopTyping();
    }

    function retryMessage(id: string) {
        updateOutbox(items => items.map(item => item.input.messageTemporaryId === id && item.status === "failed"
            ? { ...item, status: "queued", error: undefined } : item));
    }

    const dateText = (value: string, time = false) => new Date(value).toLocaleString(navigator.language || "tr-TR",
        time ? { hour: "2-digit", minute: "2-digit" } : { day: "2-digit", month: "2-digit", year: "numeric" });
    return <div className={style.container}>
        <div className={style.conversationDiv}>
            {sender && conversations.map(conversation => {
                const other = conversation.participants.find(user => user._id !== sender._id);
                const lastMessage = conversation.messages[conversation.messages.length - 1];
                const unread = conversation.messages.filter(message => message.receiverId._id === sender._id && !message.seenByReceiver).length;
                return <div key={conversation._id} role="button" tabIndex={0}
                    className={`${style.conversation} ${selectedId === conversation._id ? style.selectedConversation : ""}`}
                    onClick={() => { stopTyping(); setSelectedId(conversation._id); setDirectReceiver(null); setDraft(""); }}
                    onKeyDown={event => { if (event.key === "Enter") event.currentTarget.click(); }}>
                    <div className={style.conversationInfo}>
                        <div><p className={style.conversationInfoP}>{other?.username ?? "Silinmiş kullanıcı"}
                            {unread > 0 && <span style={{ color: "lightgreen" }}> ({unread})</span>}</p>
                            <p className={style.conversationMessage}>{lastMessage?.message ?? "Henüz mesaj yok"}</p></div>
                        {lastMessage && <div><p className={style.conversationInfoDate}>{dateText(lastMessage.createdAt)}</p>
                            <p className={style.conversationInfoDate}>{dateText(lastMessage.createdAt, true)}</p></div>}
                    </div>
                </div>;
            })}
        </div>
        <div className={style.chatDiv}>
            <div className={style["chatInfoDıv"]}>
                <p className={style.chatInfoP}>{receiver?.username}</p>
                {receiver && <p className={`${style.chatInfoP} ${receiver.writingTo === sender?._id ? style.colorGreen : ""}`}>
                    {receiver.online ? receiver.writingTo === sender?._id ? "typing..." : "online" : lastSeen(receiver)}</p>}
            </div>
            <p className={style.line}> </p>
            {error && <p role="alert">{error}</p>}
            <div className={style.messagesDiv}>
                {loading ? <p>Mesajlar yükleniyor...</p> : visibleMessages.length ? visibleMessages.map(message =>
                    <div key={message.senderId._id === sender?._id ? message.clientMessageId ?? message._id : message._id}
                        className={message.senderId._id === sender?._id ? style.sentMessage : style.receivedMessage}>
                        <p className={style.messageP}>{message.message}</p>
                        <div className={style.time_checkDiv}><span>{dateText(message.createdAt, true)} </span>
                            {message.outgoing ? <span className={message.outgoing.status === "failed" ? style.failedStatus : style.deliveryStatus}>
                                {message.outgoing.status === "failed" ? <>
                                    <span title={message.outgoing.error}>Gönderilemedi </span>
                                    <button type="button" className={style.retryMessageButton}
                                        onClick={() => retryMessage(message._id)}>Tekrar dene</button>
                                </> : message.outgoing.status === "sending" ? "Sending…" : "Bekliyor"}
                            </span> : message.senderId._id === sender?._id && <span
                                title={message.seenByReceiver ? "Okundu" : "Gönderildi"}
                                aria-label={message.seenByReceiver ? "Okundu" : "Gönderildi"}
                                className={message.seenByReceiver ? style.messageTickColor : ""}>✓✓</span>}</div>
                    </div>) : <p className={style.receivedMessage}>{receiver ? "Sohbete başlamak için ilk mesajı gönder." : "Mesajlaşmak için bir kullanıcı seç."}</p>}
                <div ref={messagesEndRef} />
            </div>
            <div className={style.sendMessageDiv}>
                <Form id="sendMessageForm" onSubmit={sendMessage}>
                    <Form.Control as="textarea" aria-label="Mesaj" className={style.sendMessageControl}
                        value={draft} maxLength={10000} disabled={!sender || !receiver} onChange={event => handleTyping(event.target.value)}
                        onInput={event => {
                            const element = event.currentTarget;
                            element.style.height = "40px";
                            element.style.height = `${Math.min(element.scrollHeight, 120)}px`;
                            element.style.overflowY = element.scrollHeight > 120 ? "auto" : "hidden";
                        }}
                        onKeyDown={event => {
                            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) void sendMessage(event);
                        }} />
                </Form>
                <button type="submit" form="sendMessageForm" aria-label="Mesaj gönder" className={style.sendMessageButton}
                    disabled={!sender || !receiver || !draft.trim()}>→</button>
            </div>
        </div>
    </div>;
};

export default ChatPage;
