# WAPRO Automation Environment (WAE)

Internal tooling that automates back-office tasks for a company selling products on **Allegro** and using **WAPRO Mag** as its ERP.

The first key feature: automatically generate **receipts in WAPRO Mag** based on Allegro order data.

> Keep this file short and simple: only facts and rules an agent can't easily learn from the code. One line per rule, no long explanations.

## Tech stack

- **TypeScript** everywhere (ESM), pnpm workspaces
- **Hono** – API server (`apps/api`), validated with **valibot** (`@hono/valibot-validator`)
- **Next.js** + **shadcn/ui** – web dashboard (`apps/web`)
- **Drizzle ORM** + **SQLite** (libsql) – the app's own database (`packages/db`)
- **MSSQL** – direct access to the WAPRO Mag database (`packages/integrations/wapro`)
- **valibot** – schemas and validation
- **Vitest** – tests

## Layout

- `apps/api` – Hono REST API
- `apps/web` – Next.js frontend (consumes API types via `@wae/api-types`)
- `packages/*` – domain packages (`receipt`, `order`, `offer`, `product`, `channel`, `invoice`) plus the shared ones below
- `packages/contract` – every entity schema with its type, derived from the tables, and the sales channel adapter contract. Take them from here, never recalculate them
- `packages/lib` – helpers with no domain knowledge, `newId()` included
- `packages/kernel` – pure business rules and helpers that know the domain; no database, usable in the web app
- `packages/db` – tables, client, `Tx`; `@wae/db/schemas` has the tables without the client
- `packages/error` – app errors and their shortcuts
- `packages/integrations/allegro` – Allegro API client (auth, orders, offers)
- `packages/integrations/wapro` – WAPRO Mag (MSSQL) access
- `packages/test` – shared test helpers (`useTestDb`, DB seeders, fetch/HTTP mocks); imports only `@wae/db` and `@wae/lib`. Package-specific fixtures stay in their package (e.g. `@wae/allegro/testing`)

Packages are imported as `@wae/<name>` and resolve to their built `dist/`, so rebuild a package after changing it.

## Commands

- `pnpm build` – build all packages and apps
- `pnpm dev:api` / `pnpm dev:web` – run API / web in dev mode
- `pnpm test` – run Vitest across `packages/*` and `apps/*`
- `pnpm --filter @wae/db generate --name <name>` – write a migration after changing a table; the API applies migrations on startup
- `ALLEGRO_MOCKING_SERVICE_MODE` / `WAPRO_MOCKING_SERVICE_MODE=true` – run without Allegro / WAPRO; steps in `docs/architecture/orders.md`
- `pnpm lint` – run oxlint across the whole repo, `apps/web` included

## Rules

- Never trust the frontend, external APIs or the user: validate every input at a boundary (request body, params, query, external API responses).
- Validate input at the app boundary (e.g. Hono route middleware), not inside package services. Packages export their valibot schemas for the boundary to use; services accept already-parsed values.
- A domain package's services take `tx` first, export their input schema as `<service>InputSchema` (tested with `servicesWithoutSchema()`), and are safe to repeat: the same data gives the saved result, different data is a `conflict()`.
- Transactions run one at a time: never open one inside another, and never call a sales channel inside one.
- The app makes every row id with `newId()`, never the database. When equal rows can both be real (refunds, returns), the caller sends the id.
- After writing or changing code, run `pnpm lint` from the repo root and fix every error before calling the work done; the web app's own ESLint doesn't replace it.
- Ask before changes that touch architecture (package boundaries, error model, data flow, new patterns): propose the best options, recommend one, and explain clearly why.
- Before writing a util, helper or hook, search the shared dirs (e.g. `packages/lib`, `packages/kernel`, `apps/web/src/hooks`, `apps/web/src/lib`) and reuse what exists; if it's new and could serve other packages or components, put it in the most fitting shared dir instead of next to its first caller.
