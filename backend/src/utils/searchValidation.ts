import createHttpError from "http-errors";
import offerModelMap from "./offerModelMap";
import { sortTable } from "./sortTable";

export function validateSearchQuery(query: {
    serviceName?: unknown; username?: unknown; sort?: unknown; page?: unknown; index?: unknown;
}, admin: boolean) {
    const { serviceName, username, sort, page, index } = query;
    if ((!admin || serviceName) && (typeof serviceName !== "string" || !Object.prototype.hasOwnProperty.call(offerModelMap, serviceName))) {
        throw createHttpError(400, "Invalid service");
    }
    if (username !== undefined && (typeof username !== "string" || username.length > 100)) throw createHttpError(400, "Invalid username");
    if (sort !== undefined && (typeof sort !== "string" || (sort !== "" && !Object.prototype.hasOwnProperty.call(sortTable, sort)))) {
        throw createHttpError(400, "Invalid sort");
    }
    if (page !== undefined && (typeof page !== "string" || !/^\d+$/.test(page) || Number(page) < 1 || Number(page) > 2500)) {
        throw createHttpError(400, "Invalid page");
    }
    if (admin && index !== "users" && index !== "offers") throw createHttpError(400, "Unsupported index");
}

export function parseSearchFilter(raw: unknown): Record<string, unknown> {
    if (raw === undefined || raw === "") return {};
    if (typeof raw !== "string" || raw.length > 10000) throw createHttpError(400, "Invalid search filter");
    let parsed: unknown;
    try { parsed = JSON.parse(raw); } catch { throw createHttpError(400, "Invalid search filter"); }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw createHttpError(400, "Invalid search filter");
    const entries = Object.entries(parsed);
    if (entries.length > 30) throw createHttpError(400, "Too many filters");
    for (const [key, value] of entries) {
        if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(key) || ["__proto__", "constructor", "prototype"].includes(key)) throw createHttpError(400, "Invalid filter field");
        if (key === "searchInput") {
            if (typeof value !== "string" || value.length > 200) throw createHttpError(400, "Invalid search text");
        } else if (Array.isArray(value)) {
            if (value.length > 100 || value.some(item => !["string", "number", "boolean"].includes(typeof item))) throw createHttpError(400, "Invalid filter values");
        } else if (value && typeof value === "object") {
            for (const [bound, limit] of Object.entries(value)) {
                if (!["min", "max"].includes(bound) || (!["number", "string"].includes(typeof limit)) ||
                    (limit !== "" && !Number.isFinite(Number(limit)))) throw createHttpError(400, "Invalid filter range");
            }
        } else if (value !== null && !["string", "number", "boolean"].includes(typeof value)) {
            throw createHttpError(400, "Invalid filter value");
        }
    }
    return parsed as Record<string, unknown>;
}
