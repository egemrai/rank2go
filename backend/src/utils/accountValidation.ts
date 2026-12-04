import { domainToASCII } from "node:url";
import { createHash } from "node:crypto";
import isEmail from "validator/lib/isEmail";
import createHttpError from "http-errors";

export function validateNewUsername(value: unknown): asserts value is string {
    if (typeof value !== "string" || value.length < 4) {
        throw createHttpError(400, "Username must be at least 4 characters.");
    }
    if (value.length > 22) {
        throw createHttpError(400, "Username must be at most 22 characters.");
    }
    if (!/^[a-z](?:[a-z0-9]|[_.](?![_.])){3,21}$/.test(value) || /\s/.test(value)) {
        throw createHttpError(400, "Invalid username format");
    }
}

export function parseEmail(value: unknown): { email: string; key: string } {
    if (typeof value !== "string" || value.length > 254) {
        throw createHttpError(400, "Enter a valid email address.");
    }
    const input = value.trim();
    const at = input.lastIndexOf("@");
    const domain = at > 0 ? domainToASCII(input.slice(at + 1)).toLowerCase() : "";
    const email = domain ? `${input.slice(0, at)}@${domain}` : "";
    if (!email || email.length > 254 || !isEmail(email, {
        allow_utf8_local_part: false, allow_display_name: false, require_tld: true,
    })) throw createHttpError(400, "Enter a valid email address.");

    // Rank2Go treats email identity as case-insensitive. Preserve spelling for
    // display/delivery; never remove Gmail dots or +tags. Ambiguous legacy
    // matches are refused rather than selecting an arbitrary account.
    return { email, key: email.toLowerCase() };
}

export function validateNewPassword(value: unknown): asserts value is string {
    if (typeof value !== "string" || !/^(?=.*\d)(?=.*[a-z])(?=.*[A-Z]).{8,32}$/.test(value) ||
        Buffer.byteLength(value, "utf8") > 72) {
        throw createHttpError(400, "Password must contain at least one uppercase letter, one lowercase letter, one number, and be between 8-32 characters.");
    }
}

export function validateCurrentPassword(value: unknown): asserts value is string {
    if (typeof value !== "string" || !value || Buffer.byteLength(value, "utf8") > 72) {
        throw createHttpError(400, "Enter your current password.");
    }
}

export function privateRateKey(value: string): string {
    return createHash("sha256").update(value).digest("hex");
}

