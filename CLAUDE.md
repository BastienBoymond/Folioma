# Folioma — Claude Code Rules

## Project Overview

Folioma is a monorepo with npm workspaces. User-facing platforms:
- `apps/web` — Next.js web app
- `apps/mobile` — React Native app

Other apps: `apps/backend` (Express + PostgreSQL API), `apps/site-vitrine` (marketing site), `apps/shared` (code shared by web and the marketing site).

Shared libraries (platform-agnostic):
- `libs/shared-types` — TypeScript interfaces only
- `libs/core` — Pure business logic (squarify, enrich, colors, currency)
- `libs/api-client` — API calls
- `libs/portfolio-manager`, `libs/history-manager` — Domain logic

---

## Rules

### 1. Cross-Platform Parity
Every new user-facing feature **must be implemented on both platforms**: web and mobile. Never ship a feature to only one platform without an explicit decision noted by the user. If a platform implementation is intentionally deferred, leave a `// TODO(platform): <reason>` comment.

### 2. Business Logic Belongs in Libs
Never write business logic inside an app. If logic could be reused across platforms, it goes in the appropriate `libs/` package. Apps are responsible only for rendering and platform-specific glue code.

### 3. Shared Types First
Any new data structure shared between apps or between frontend and backend must be defined in `libs/shared-types` first, never duplicated per platform.

### 4. No DOM or Platform APIs in Libs
`libs/*` packages must stay platform-agnostic. No `window`, `document`, `AsyncStorage`, or any platform-specific API. These belong in platform-specific adapters inside each app.

### 5. New Backend Endpoints Must Be Exposed in api-client
Any new Express route in `apps/backend` must have a corresponding function added to `libs/api-client`. Apps must never hand-craft `fetch` calls for backend endpoints.

### 6. French UI Language
All user-facing text (labels, buttons, error messages, placeholders) must be written in French. No English strings in the UI.

### 7. Dark Theme Consistency
Stick to the established color palette across all platforms:
- Background: `#1a1a2e`
- Surface: `#16213e`
- Border: `#0f3460`
- Accent: `#e94560`

Do not introduce new colors without aligning them with this palette.

### 8. TypeScript — No `any`
All new code must be typed. Never use `any`. Prefer narrowing and explicit interfaces over type assertions.

### 9. Build Order
Libs must be built before apps. Always run `npm run build:libs` before building any app. When in doubt: `npm run build`.

### 10. Do Not Over-Engineer
Do not add abstractions, helpers, or utilities for one-off operations. Do not add error handling for scenarios that cannot happen. Do not add comments to obvious code.

### 11. Database Migrations
Folioma started on shared hosting where the app's database role (`folioma_app`) had **no sequence permissions**. The schema keeps those constraints so it works with any role setup:

- Create a manual migration file in `apps/backend/drizzle/` (e.g. `0022_my_feature.sql`) and append it to `apps/backend/migrations.txt`: the Docker image and the test database apply migrations in that order
- Use `CREATE TABLE IF NOT EXISTS` and `CREATE INDEX IF NOT EXISTS` so migrations can be re-run
- Use `serial PRIMARY KEY`, but never call `nextval()`: the backend allocates IDs with `nextId()` from `apps/backend/src/db/index.ts` (`MAX(id) + 1`)
- End every new table block with `GRANT ALL ON TABLE "table_name" TO folioma_app;`
- **Do NOT add GRANT on sequences**
- Existing installs apply new migrations manually with `psql`

### 12. Premium Gating
Check Premium access with `hasPremiumAccess()` or the `requirePaid` middleware, never with `tier === "paid"`. Billing is off by default (`BILLING_ENABLED=false`) and every account then has Premium access; with billing on, only paid accounts do.
