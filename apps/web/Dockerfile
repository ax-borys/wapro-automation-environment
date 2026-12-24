ARG NODE_VERSION=24.19.0-slim

FROM node:${NODE_VERSION} AS deps

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

COPY apps/web/package.json apps/web/package.json
COPY apps/api/package.json apps/api/package.json

COPY packages/contract/package.json packages/contract/package.json
COPY packages/error/package.json packages/error/package.json
COPY packages/analytics/package.json packages/analytics/package.json
COPY packages/channel/package.json packages/channel/package.json
COPY packages/order/package.json packages/order/package.json
COPY packages/offer/package.json packages/offer/package.json
COPY packages/product/package.json packages/product/package.json
COPY packages/receipt/package.json packages/receipt/package.json
COPY packages/invoice/package.json packages/invoice/package.json
COPY packages/api-types/package.json packages/api-types/package.json

COPY packages/lib/package.json packages/lib/package.json
COPY packages/kernel/package.json packages/kernel/package.json
COPY packages/db/package.json packages/db/package.json
COPY packages/test/package.json packages/test/package.json

COPY packages/integrations/wapro/package.json packages/integrations/wapro/package.json
COPY packages/integrations/allegro/package.json packages/integrations/allegro/package.json


RUN  --mount=type=cache,target=/root/.local/share/pnpm/store \
    corepack enable pnpm && corepack use pnpm@latest && pnpm install --frozen-lockfile --filter @wae/web


FROM node:${NODE_VERSION} AS builder

WORKDIR /app

COPY --from=deps /app ./

COPY . .

ENV NODE_ENV=production
ENV API_URL=http://api:8082

RUN corepack enable pnpm && corepack use pnpm@latest && pnpm --filter @wae/web... build

FROM node:${NODE_VERSION} AS runner

WORKDIR /app

ENV NODE_ENV=production

COPY --from=builder --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=builder --chown=node:node /app/apps/web/public ./apps/web/public
COPY --from=builder --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static

USER node

EXPOSE 3000

CMD ["node", "apps/web/server.js"]
