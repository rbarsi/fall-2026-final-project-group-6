# Security review (#41)

Review of **Find My Item!** (Campus Lost and Found) before the final release. It covers the checks listed in issue #41: access to other users' data, sessions and CSRF, input handling, login rate limiting, dependencies, and secrets.

## Summary

| Area | Result | Evidence |
|---|---|---|
| Access to other users' accounts, listings, and comments | Protected | Owner checks in the routes; tests in `auth-listings.test.ts` and `comments-permissions.test.ts` |
| Session cookies | Protected | `HttpOnly`, `Secure` in production, `SameSite=Lax`, stored in Postgres, new session on login |
| Cross-site request forgery (CSRF) | **Added a second layer** | `SameSite=Lax` cookie plus a new Origin check (`middleware/sameOrigin.ts`); tests in `security.test.ts` |
| SQL injection | Protected | Every query uses Kysely parameters, including full-text search |
| Cross-site scripting (XSS) | Protected | React escapes user text; no `dangerouslySetInnerHTML`; new Content-Security-Policy header |
| Login rate limiting | **Added** | `middleware/rateLimit.ts`; tests in `security.test.ts` |
| Security headers | **Added** | `helmet`; removes `X-Powered-By: Express` |
| Dependencies | **Fixed** | `npm audit`: 0 vulnerabilities after updating Vite to 6.4.6 |
| Secrets | None committed | `.env` is ignored; no secrets in the git history; production secrets live in Render's environment settings |

## Access to other users' data

- **Listings:** anyone can read listings. Only the owner can edit or delete one (403 for other users). `user_id` always comes from the session, never from the request body.
- **Comments:** anyone can read them. Only logged-in users can post, and only the author can edit or delete a comment. The author is always the logged-in user.
- **Accounts:** `/api/profile` only reads and changes the logged-in user's own account. It accepts only `name` and `email`. `GET /api/users/:id` returns only `id` and `username`, never email or password hash.
- **Passwords:** hashed with bcrypt (cost 10) and never returned by the API.
- **Private claims:** the app has no claims feature yet, so there is nothing to test. Any future messaging or claims feature needs the same owner checks.

## Sessions and CSRF

- The session cookie is `HttpOnly` (JavaScript cannot read it), `Secure` in production (only sent over HTTPS), `SameSite=Lax`, and expires after 24 hours.
- Logging in creates a new session ID (`req.session.regenerate`), which prevents session fixation. Logging out destroys the session on the server.
- **CSRF:** `SameSite=Lax` already keeps the cookie off most requests that start on another site, and the API only accepts JSON. As a second layer, any `POST`, `PUT`, or `DELETE` with an `Origin` header from another site now gets **403**. The site itself and the local Vite server (`http://localhost:5173`) are allowed.

## Input handling

- Signup checks name (up to 100 characters), email format (up to 255), and password length (8 to 72, bcrypt's limit).
- Listings check required fields, `status`, `location_id` (must be a real campus location), and the date format. Searches over 200 characters return 400.
- Comments are limited to 2,000 characters. IDs in URLs must be positive integers.
- JSON request bodies are limited to 100 KB (Express default).

## Rate limiting

| Route | Limit | Why |
|---|---|---|
| `POST /api/auth/login`, per email and address | 10 **failed** attempts per 15 minutes | Stops password guessing on one account |
| `POST /api/auth/login`, per address | 50 **failed** attempts per 15 minutes | Stops trying one password against many accounts |
| `POST /api/auth/signup`, per address | 50 attempts per hour | Stops scripts creating many accounts |

Successful logins are not counted. The per-address limits are generous because many students on campus Wi-Fi can share one IP address. Blocked requests get **429** with a message the login form shows and a `Retry-After` header. On Render, `trust proxy` makes the limit use each visitor's real address instead of Render's proxy.

The counters are kept in the server's memory, so they reset when the server restarts. That is enough for one Render instance; several instances would need a shared store such as Postgres or Redis.

## Security headers

`helmet` adds a Content-Security-Policy (scripts and other resources load only from our own site), `Strict-Transport-Security` (browsers keep using HTTPS), `X-Content-Type-Options: nosniff`, and `X-Frame-Options: SAMEORIGIN` (no clickjacking through frames). It also removes `X-Powered-By`.

If the team later adds Google Maps (#38) or photos stored elsewhere (#24), the Content-Security-Policy must allow those domains, or the browser will block them.

## Dependencies

`npm audit` reported one moderate issue in Vite 6.4.4 ([GHSA-8g5g-mxqh-grgj](https://github.com/advisories/GHSA-8g5g-mxqh-grgj)). It only affects the Vite **development** server, not the live site, which Express serves from the built files. Vite was updated to 6.4.6 (same major version) instead of running `npm audit fix`. `npm audit` now reports 0 vulnerabilities.

## Known limitations (accepted)

- Signup tells you when an email is already registered (409), so someone could check whether an email has an account. Login uses one message for both a wrong email and a wrong password.
- A login with an unknown email returns slightly faster than one with a wrong password, because no password hash is checked.
- Listing titles, descriptions, and comments are shown as plain text and are not checked for offensive content.
