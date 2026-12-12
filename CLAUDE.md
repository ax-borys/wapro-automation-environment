# WAPRO Automation Environment (WAE)

Internal tooling that automates back-office tasks for a company selling products on **Allegro** and using **WAPRO Mag** as its ERP.

The first key feature: automatically generate **receipts in WAPRO Mag** based on Allegro order data.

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
- `apps/wae-cli` – CLI utilities
- `packages/*` – domain packages (`receipt`, `order`, `offer`, `product`, `customer`, `invoice`, …) plus shared ones (`db`, `core`, `kernel`, `error`, `types`)
- `packages/integrations/allegro` – Allegro API client (auth, orders, offers)
- `packages/integrations/wapro` – WAPRO Mag (MSSQL) access

Packages are imported as `@wae/<name>` and resolve to their built `dist/`, so rebuild a package after changing it.

## Commands

- `pnpm build` – build all packages and apps
- `pnpm dev:api` / `pnpm dev:web` – run API / web in dev mode
- `pnpm test` – run Vitest across `packages/*`
