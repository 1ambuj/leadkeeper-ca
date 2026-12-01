# Security notes (backend)

## Cookie sessions

Login sets an httpOnly cookie named `ssa_access_token` (path `/`, `SameSite=Lax`, `Secure` when `NODE_ENV=production`). The cookie holds a random session token; only its SHA-256 hash is stored in the database. Role is never stored in the cookie.

## CSRF protection

Cross-site form posts cannot set custom headers. Every non-`GET` / `HEAD` / `OPTIONS` request must include:

- Header `X-Requested-With: ssa-web`
- `Origin` equal to `CORS_ORIGIN` (or, if `Origin` is absent, a `Referer` whose origin matches)

Otherwise the API responds `403` with `{ "error": "Request blocked" }`. The check runs once for all routes (including `/api/auth/login`).

CORS allows only the exact `CORS_ORIGIN` value, with credentials, and a short allowed-headers list (`Content-Type`, `X-Requested-With`).

## Required environment variables

| Variable | Required | Notes |
|----------|----------|--------|
| `DATABASE_URL` | yes | `postgres://` or `postgresql://` URL; reject placeholders like `change-me` |
| `CORS_ORIGIN` | yes | Exact origin, e.g. `http://localhost:3000` (no `*`) |
| `PORT` | no (default `4000`) | Listen port |
| `NODE_ENV` | no (default `development`) | `development` \| `production` \| `test` |
| `SESSION_ABSOLUTE_HOURS` | no (default `12`) | Absolute session lifetime |
| `SESSION_IDLE_HOURS` | no (default `2`) | Idle timeout |
| `SEED_USER_PASSWORD` | seed script only | Not validated at API startup |
| `EMAIL_PROVIDER` | no (default `console`) | `console` \| `smtp` \| `resend` |
| `SMTP_*` / `RESEND_API_KEY` / `EMAIL_FROM` | when not console | Real mail credentials — never commit |

Startup validates the API variables with Zod and exits if a required value is missing or still a `change-me` placeholder. In `NODE_ENV=test`, safe test defaults are allowed.

## Other controls

- Helmet is enabled on the Express app.
- Login is rate-limited per IP; accounts lock after repeated failed passwords.
- Deactivating a user revokes all of that user's sessions.
