# @wae/test

Shared Vitest helpers for temporary SQLite databases, seed rows, HTTP requests, storage and export checks. Keep fixtures specific to one package in that package.

## Core concepts

A seed creates a row with test defaults. It does not import an order or run domain rules. Seed the relations your test exercises. Override default external ids when inserting multiple rows with the same unique key.

## How it works

`useTestDb` registers hooks once per isolated test file. It initializes and migrates a temporary file before the suite, resets the tables before each test, then closes the client and attempts to remove the directory. A path check refuses to migrate or reset a database initialized elsewhere. Cleanup failures are logged.

## Requirements

Use Vitest with file isolation. Let the setup file own initialization. Keep tests sharing a database sequential. The helpers use Drizzle and drizzle-seed. The only permitted workspace imports are `@wae/db` including its schema subpath and `@wae/lib`. Fetch tests need web Request and Response globals.

## API

### SQLite

Seed functions return promises of inserted rows. Overrides are partial insert objects. Database errors, including duplicate keys, propagate.

| Export | Use |
| --- | --- |
| `useTestDb(): void` | Register the hooks. A different initialized path or missing test database throws `Error`. |
| `SeedTarget` | `Pick<Db, 'insert'>`. A database or an open transaction. |
| `seedChannel(overrides?)` | Inserts an Allegro channel. |
| `seedContact(overrides?, target = db)` | Inserts an address and a contact. |
| `seedOrder(channelId, overrides?, target = db)` | Inserts a pending prepaid receipt order with a new buyer unless a buyer id is given. No positions or fulfillment. |
| `offerInput(channelId, overrides?)` | Synchronously builds offer insert values with a fresh id. No write. |
| `seedOffer(channelId, overrides?)`, `seedProduct(overrides?)` | Insert an offer or a WAPRO product on the shared database. |

### HTTP and storage

| Export | Use |
| --- | --- |
| `mockFetch(handler)` | Stubs global fetch with a Vitest spy. Handler takes a Request and returns a Response or promise. Returns `{ fetchMock, requests }` where entries hold `{ request, body: string }`. Handler failures reject fetch. Restore globals after use. |
| `jsonResponse(body, status = 200): Response` | JSON response. Normal serialization and Response constructor errors apply. |
| `bearer(request): string \| undefined` | Reads Authorization and strips a leading `Bearer `. Missing header gives undefined. |
| `formBody(body: string)` | Decodes form text into a string record. Last value for each key wins. |
| `memoryStorage(): MemoryStorage` | Fresh string Map in `data`, with `getItem(key)` returning string or null, `setItem(key, value)`, `removeItem(key)` and `clear()`. |
| `servicesWithoutSchema(exports): string[]` | Lists enumerable exported functions with runtime arity above one missing a matching `<name>InputSchema` property. It checks names only. |

## How to use

In the consuming project's Vitest setup file, as in [order](../order/src/test/setup.ts), call the helper once.

```ts
import { useTestDb } from '@wae/test';

useTestDb();
```

In a test file using that setup, pass the transaction through for related inserts.

```ts
import { db } from '@wae/db';
import { seedChannel, seedOrder } from '@wae/test';
import { expect, it } from 'vitest';

it('seeds a pending order', async () => {
   const channel = await seedChannel();
   const order = await db.transaction(tx => seedOrder(channel.id, {}, tx));
   expect(order.status).toBe('PENDING');
});
```
