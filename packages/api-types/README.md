# @wae/api-types

Gives the dashboard the Hono route types from the API. It has no runtime client or server.

## Requirements

The declarations depend on `@wae/api`. Use a type-only import and get `hc` from `hono/client`. The API entry point initializes databases and starts jobs when executed.

## API

`AppType` is the type of the [Hono app](../../apps/api/src/app.ts) with its global JSON error responses. It lets Hono infer route names, request bodies, queries and responses. Runtime validation still belongs to the caller.

## How to use

```ts
import type { AppType } from '@wae/api-types';
import { hc } from 'hono/client';

const client = hc<AppType>('/api');
const response = await client.overview.$get();
```

The dashboard passes that request promise and `overviewSchema` to [ask](../../apps/web/src/lib/ask.ts).
