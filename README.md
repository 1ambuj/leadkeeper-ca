# CA Pre-Sales Tracker

Pre-sales & lead follow-up system for CA firms.  
**"No lead is ever forgotten, and the right consultant is reminded at the right time."**

## Folder structure

```
ca-presales-tracker/
├── apps/
│   ├── web/          ← Frontend (React 19 + Vite) — own package.json
│   └── backend/      ← API (Express + PostgreSQL) — own package.json
├── packages/
│   └── shared/       ← Shared business rules & types (`@shared/...`)
├── docs/             ← Documentation only
└── README.md
```

| Folder | Purpose |
|---|---|
| `apps/web` | Browser UI (product data via Postgres API; theme/sim clock may use localStorage) |
| `apps/backend` | REST API, migrations, seed |
| `packages/shared` | Pure TypeScript rules/types used by both apps |
| `docs` | Specs — not runtime code |

Each app has its **own** `package.json` and lockfile. Root `package.json` is **only scripts** (start both apps) — not a workspace.

## Quick start

```bash
# Once: install each app + root script helper
cd apps/web && npm install && cd ../..
cd apps/backend && npm install && cd ../..
npm install          # root: concurrently for npm run dev

# Both frontend + backend together
npm run dev          # web :3000 + api :4000

# Or separately
npm run dev:web
npm run dev:backend
npm run migrate
```

## Shared imports

```ts
import { canCreateLead } from '@shared/domain';
import type { Lead } from '@shared/types';
```

Path aliases point at `packages/shared` (configured in each app’s `tsconfig` / Vite). No React, `localStorage`, or `pg` inside `packages/shared`.
