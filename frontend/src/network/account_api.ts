import { User } from "../models/user";

export class AccountApiError extends Error {
    constructor(message: string, public readonly status: number, public readonly retryAfter: number = 0) {
        super(message);
        this.name = "AccountApiError";
    }
}

export interface AccountResult { message: string; requiresLogin?: boolean; }
export type AccountPurpose = "verify-email" | "reset-password" | "change-email-old" | "change-email-new";

async function request<T>(path: string, body?: object): Promise<T> {
    const response = await fetch(`${process.env.REACT_APP_BACKEND_URL}/api/account${path}`, {
        method: body ? "POST" : "GET", credentials: "include", cache: "no-store",
        ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
        if (response.status === 401) window.dispatchEvent(new Event("rank2go:session-expired"));
        throw new AccountApiError(data?.error || "The request could not be completed. Please try again.", response.status, Number(response.headers.get("Retry-After")) || 0);
    }
    return data as T;
}

export const getAccount = () => request<User>("/");
export const requestVerification = () => request<AccountResult>("/verify-email", {});
export const forgotPassword = (email: string) => request<AccountResult>("/forgot-password", { email });
export const changeEmail = (newEmail: string, confirmEmail: string, currentPassword: string) =>
    request<AccountResult>("/change-email", { newEmail, confirmEmail, currentPassword });
export const changePassword = (currentPassword: string, newPassword: string, confirmPassword: string) =>
    request<AccountResult>("/change-password", { currentPassword, newPassword, confirmPassword });
export const completeAction = (purpose: AccountPurpose, token: string, newPassword?: string, confirmPassword?: string) =>
    request<AccountResult>("/complete-action", { purpose, token, newPassword, confirmPassword });
export const actionDetails = (purpose: AccountPurpose, token: string) =>
    request<{ purpose: AccountPurpose; newEmail: string | null }>("/action-details", { purpose, token });

export function accountErrorMessage(error: unknown): string {
    return error instanceof AccountApiError ? error.message : "Could not connect. Please check your connection and try again.";
}

export function passwordValidationError(password: string): string {
    if (!/^(?=.*\d)(?=.*[a-z])(?=.*[A-Z]).{8,32}$/.test(password)) return "Password must contain at least one uppercase letter, one lowercase letter, one number, and be between 8-32 characters.";
    if (new TextEncoder().encode(password).length > 72) return "Your password is too long for the characters used. Use fewer characters.";
    return "";
}
