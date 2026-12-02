import env from "./validateEnv";

export const frontendOrigin = new URL(env.FRONTEND_SITE_URL).origin;
export const trustedOrigins = new Set([
    frontendOrigin,
    new URL(env.BACKEND_SITE_URL).origin,
]);
