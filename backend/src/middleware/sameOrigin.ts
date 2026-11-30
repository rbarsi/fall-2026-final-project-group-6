import type { NextFunction, Request, Response } from "express";

// The Vite development server, which is also allowed by CORS.
const DEV_FRONTEND_ORIGIN = "http://localhost:5173";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

// Cross-site request forgery (CSRF) protection.
//
// The session cookie is SameSite=Lax, so browsers already leave it off most
// requests that start on another site. This is a second layer: browsers send
// an Origin header with every POST, PUT, and DELETE, so a request that
// changes data and comes from a page on another site is rejected.
// Requests without an Origin header (curl, tests, server-to-server) are allowed,
// because the attack only works from a victim's browser.
export function requireSameOrigin(req: Request, res: Response, next: NextFunction) {
    if (SAFE_METHODS.has(req.method)) {
        next();
        return;
    }

    const origin = req.get("origin");

    if (!origin || origin === DEV_FRONTEND_ORIGIN) {
        next();
        return;
    }

    let originHost: string;

    try {
        originHost = new URL(origin).host;
    } catch {
        originHost = "";
    }

    if (originHost !== "" && originHost === req.get("host")) {
        next();
        return;
    }

    res.status(403).json({ message: "Cross-site requests are not allowed" });
}
