# Backend progress

The React app still reads `localStorage`. Layout: `apps/web/` (frontend), `apps/backend/` (`ca-presales-server`, port 4000), `packages/shared/` (domain + types as `@shared/...`).

## Foundation (this prompt � B1)

- Repo hygiene, `.env.example` files, shared domain/types.
- Express hardening: `GET /health`, CORS from `CORS_ORIGIN`, helmet, JSON 1mb limit, central error handler, `asyncHandler`, Zod `validate` helper.
- Migration runner (`npm run migrate`) with `schema_migrations`.
- Schema through migration `013` (lookups, notes, activity_logs, notifications, email_outbox, settings, holidays, import_history, indexes).
- Dev seed (`npm run seed`) and optional DB tests (`TEST_DATABASE_URL`).

See `docs/DATABASE_SCHEMA.md`.

## Planned prompt order

| Prompt | Focus |
|---|---|
| **B2** | Auth and roles � JWT login, password hashes, Bearer middleware, admin vs consultant guards |
| **B3** | Users and settings API � CRUD users, leave/backup, notification prefs, settings/holidays/sources/reasons |
| **B4** | Leads API � list/filter/search with visibility rules, create (GR-01), update, close/archive/reopen, duplicates |
| **B5** | Follow-ups and outcomes API � schedule, complete, snooze/reschedule, reassign; consultations |
| **B6** | Notifications, audit, and reminder job � append-only notes/activity, notification list/read, cron/job calling `runReminderJob`, email outbox |
| **B7** | Import, export, and dashboard � import history, spreadsheet endpoints, stats matching Today/Admin |
| **B8** | Hardening � rate limits, pagination, production logging, backup/restore notes, FE cutover from localStorage |

## Already on the server (early stubs)

| File | Role |
|---|---|
| `apps/backend/src/db/pool.ts` | Postgres pool |
| `apps/backend/src/db/migrate.ts` | Ordered `.sql` migrations |
| `apps/backend/src/db/seed.ts` | Dev data (refuses production) |
| `apps/backend/src/modules/*` | Early users/leads/follow-ups/consultations controllers (no auth yet) |
| `apps/backend/index.ts` | Express app, `/health`, mounts, error handler |

A request travels: browser ? controller ? service ? pool ? PostgreSQL. Domain rules stay in `@shared/domain` and must be called from services, not reinvented in SQL.

## Local commands

```powershell
cd apps/backend
copy .env.example .env   # then edit placeholders; never commit .env
npm install
npm run migrate
npm run migrate          # second run applies nothing
npm run seed             # NODE_ENV must not be production
npm run dev
```

Health check: `GET http://localhost:4000/health` ? `{ "status": "ok" }`.

Front end stays on Vite port 3000 with localStorage until a later cutover prompt.
