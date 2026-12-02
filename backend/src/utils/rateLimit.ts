import { redisClient } from "../redis/client";

// Increment and expiry must succeed together; also repair counters left without a TTL.
const script = `
local count = redis.call('INCR', KEYS[1])
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then
    redis.call('PEXPIRE', KEYS[1], ARGV[1])
    ttl = tonumber(ARGV[1])
end
return {count, ttl}
`;

export async function consumeRateLimit(key: string, limit: number, seconds: number) {
    const result = await redisClient.eval(script, {
        keys: [key],
        arguments: [String(seconds * 1000)],
    });
    if (!Array.isArray(result) || result.length !== 2) {
        throw new Error("Invalid rate limit response");
    }
    const count = Number(result[0]);
    const ttl = Number(result[1]);
    if (!Number.isFinite(count) || !Number.isFinite(ttl)) {
        throw new Error("Invalid rate limit response");
    }
    return { allowed: count <= limit, retryAfter: Math.max(1, Math.ceil(ttl / 1000)) };
}
