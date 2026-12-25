# WAPRO Automation Environment (WAE)

Internal tool for a company that sells on **Allegro** and uses **WAPRO Mag** as its ERP. It imports orders from sales channels, tracks what staff do with them, and creates their receipts in WAPRO Mag.

> Keep this file short and simple: only facts and rules an agent can't easily learn from the code. One line per rule, no long explanations.

TypeScript (ESM) in pnpm workspaces: Hono, Next.js, Drizzle on SQLite (the app's own database), MSSQL (WAPRO's database), valibot, Vitest.

## Where code goes

- `apps/api` – validates input, opens transactions and combines packages
- `apps/web` – the dashboard, with its own `AGENTS.md`; takes API types from `@wae/api-types`
- `packages/{analytics,order,offer,product,channel,receipt,invoice}` – domain packages; they never import each other or a sales channel adapter. Add a new one to `domainPackages` in `oxlint.config.ts`, which enforces the boundaries
- `packages/kernel` – pure business rules, and any rule two domain packages need; no database, usable in the web app
- `packages/lib` – helpers with no domain knowledge
- `packages/contract` – every entity schema with its type, and the sales channel adapter contract; take them from here, never redefine them
- `packages/db` – tables and client; `@wae/db/schemas` has the tables without the client
- `packages/error` – app errors and their shortcuts, such as `conflict()`
- `packages/integrations/{allegro,wapro}` – the outside systems; a sales channel adapter never imports a domain package
- `packages/test` – shared test helpers, imports only `@wae/db` and `@wae/lib`; a package's own fixtures stay in that package

When a domain package needs another one's data, `apps/api` gets it and passes it in.

`docs/architecture` has the decisions and their reasons: read `orders.md` before changing how orders, shipping, refunds or syncing work.

`docs/issues` has the known problems, one file each: look there before fixing a bug. When you find a problem you don't fix now, add it as its `README.md` says, and set an issue to `fixed` in the commit that fixes it.

## Commands

- `pnpm build` – also the type check. Packages import each other's built `dist/`, so rebuild a package before testing what uses it
- `pnpm vitest run` – all tests once; add `--project @wae/order` for one package
- `pnpm lint` – oxlint for the whole repo
- `pnpm --filter @wae/db generate --name <name>` – write a migration after changing a table; the API applies it on startup
- `pnpm dev:api` / `pnpm dev:web` – to run without Allegro and WAPRO, follow the mock mode steps in `orders.md`

Before calling work done, run build, tests and lint, and fix every error.

## Rules

- Validate everything from outside (requests, external API responses) where it enters the app, not inside services: they take parsed values.
- A domain service takes `tx` first and exports its schema as `<service>InputSchema`; test this with `servicesWithoutSchema()`.
- A domain service is safe to repeat: the same data gives the saved result, different data is a `conflict()`.
- Transactions run one at a time: never open one inside another, and never call a sales channel inside one.
- The app makes every row id with `newId()`, never the database. When equal rows can both be real (refunds), the caller sends the id.
- Before writing a helper or hook, search `packages/lib`, `packages/kernel`, `apps/web/src/hooks` and `apps/web/src/lib`. Put a new one there if others could use it.
- Ask before changing the architecture (package boundaries, error model, data flow, new patterns): give the options, recommend one and say why.
- After changing the package, look whether its README.md needs update.
