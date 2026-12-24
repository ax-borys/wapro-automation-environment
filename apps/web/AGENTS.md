# Web app (`apps/web`)

Next.js dashboard for the WAE back office. Project-wide rules live in the root `AGENTS.md`; this file adds only what's specific to the web app.

> Keep this file short and simple: only facts and rules an agent can't easily learn from the code. One line per rule, no long explanations.

## Layout (`src/`)

- `app` – Next.js routes
- `components/ui` – shadcn/ui primitives plus the project's own UI components (e.g. `order-card`, `toolbar`, `app-dialog`, `copy-value`); never import features or widgets, take their buttons through props
- `components/features` – single user actions (e.g. `set-fiscal-number`, `edit-offer`, `order-actions`)
- `components/widgets` – page sections composed from features and UI (e.g. `orders-list`); never import another widget
- `entities` – client state (zustand) and domain helpers per entity (`order`, `offer`, …)
- `hooks`, `lib` – shared hooks and utils

## Commands

- `pnpm dev:web` (from the repo root) – dev server on port 8081
- `pnpm lint` – ESLint for the web app; oxlint (`pnpm lint` from the repo root) must pass too

## Rules

- What more than one page shows is in one store, in its entity (orders, the work list, channels, offers): every page loads into it and reads from it, and none keeps a copy or a list of ids.
- Build UI from existing components before writing new markup: first the project's own components (`components/{ui,features,widgets}` beyond stock shadcn), then shadcn/ui ones (`components/ui`); write custom markup only when neither fits.
- Dev-only pages are named `page.dev.tsx` (e.g. `/lab`); `next.config.ts` registers that extension only for `next dev`, so production builds never include them.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
