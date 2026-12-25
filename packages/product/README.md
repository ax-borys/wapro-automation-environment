# @wae/product

Copies complete ERP product lists into WAE. The API fetches WAPRO data and decides which sources to replace.

## Core concepts

A product is identified by `(src, externalId)`. Its local id stays stable across changes so offer links and delivery mappings can refer to it. `syncedAt` measures when stock was checked, including checks that found no changes.

## How it works

A nonempty scope selects the sources to replace and filters out other input. Otherwise the input selects its own sources. The last row per key wins. The service stamps all scoped rows with one time, applies changed fields, deletes missing products and inserts new ones in batches. Deletion also removes offer links and clears delivery mappings.

**An empty list with an explicit nonempty scope deletes every product in that scope.** With no selected sources the call does nothing. The [API job](../../apps/api/src/product/sync-wapro-products.ts) rejects empty WAPRO results before calling this service. It shares concurrent requests from the periodic job and the products page.

## Requirements

Pass a SQLite `Tx` and a complete parsed snapshot. `@wae/contract` supplies product fields, `@wae/kernel` compares and indexes products, and `@wae/lib` supplies ids and batching. Do not import other domains or `@wae/allegro`.

## API

| Export | Shape and use |
| --- | --- |
| `syncProductsInputSchema`, `SyncProductsInput` | Valibot array and parsed type. Each row has string `src`, `externalId`, `name`, VAT `tax` of 0, 8 or 23, optional nullable `imgSrc` and optional numeric `stock`. Supply stock for a stock refresh. |
| `SyncProductsOptions` | `{ scope?: string[] }`. Use one entry per complete source. |
| `SyncProductsReturn` | `Product[]` containing changed rows then new rows. Excludes deletions and timestamp-only updates. |
| `syncProducts(tx, input, options?): Promise<SyncProductsReturn>` | Replaces the selected sources. Repeating an unchanged snapshot returns an empty list. Database failures reject the call. |

## How to use

In the API, read the ERP before entering the SQLite queue.

```ts
import { db } from '@wae/db';
import { syncProducts, syncProductsInputSchema } from '@wae/product';
import { getProducts, WaproError } from '@wae/wapro';
import * as v from 'valibot';

const rows = await getProducts();
if (!rows.length) throw new WaproError('UNAVAILABLE', 'WAPRO gave no products.');
const input = v.parse(syncProductsInputSchema, rows.map(p => ({
   src: 'wapro', externalId: String(p.id), name: p.name,
   imgSrc: 'absent', tax: Number(p.tax), stock: p.stock,
})));
await db.transaction(tx => syncProducts(tx, input, { scope: ['wapro'] }));
```

Run the package tests from the workspace root with `pnpm vitest run --project @wae/product`.
