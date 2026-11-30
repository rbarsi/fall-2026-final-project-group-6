import type { Request } from "express";
import { rateLimit, ipKeyGenerator } from "express-rate-limit";

const FIFTEEN_MINUTES = 15 * 60 * 1000;
const ONE_HOUR = 60 * 60 * 1000;

// The client's IP address. In production, "trust proxy" makes this the
// visitor's real address instead of the hosting service's proxy.
function clientIp(req: Request) {
    return ipKeyGenerator(req.ip ?? "unknown");
}

function emailFromBody(req: Request) {
    const email = req.body?.email;
    return typeof email === "string" ? email.trim().toLowerCase() : "";
}

function tooManyAttempts(message: string) {
    return { message };
}

// Failed logins for one account from one address.
// Stops someone guessing many passwords for the same email.
// Successful logins are not counted.
export const loginAccountLimiter = rateLimit({
    windowMs: FIFTEEN_MINUTES,
    limit: 10,
    skipSuccessfulRequests: true,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: (req) => `${clientIp(req)}|${emailFromBody(req)}`,
    message: tooManyAttempts("Too many failed login attempts. Please try again in 15 minutes."),
});

// Failed logins from one address across all accounts.
// Stops someone trying one password against many emails.
// The limit is higher because students on campus Wi-Fi can share an address.
export const loginAddressLimiter = rateLimit({
    windowMs: FIFTEEN_MINUTES,
    limit: 50,
    skipSuccessfulRequests: true,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: clientIp,
    message: tooManyAttempts("Too many failed login attempts. Please try again in 15 minutes."),
});

// New accounts from one address. Stops scripts from creating many accounts.
export const signupLimiter = rateLimit({
    windowMs: ONE_HOUR,
    limit: 50,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: clientIp,
    message: tooManyAttempts("Too many sign-up attempts. Please try again later."),
});
