# @wae/offer

Manages channel offers and the WAPRO products sold in one unit of each offer. The API supplies current channel data and handles ERP refreshes.

## Core concepts

A listing belongs to one channel. Its external id can occur on other channels. An `Item` links an offer to one product and says how many pieces it takes. A bundle has several links. Receipts and stock calculations depend on those quantities.

## How it works

The [sync caller](../../apps/api/src/sync/save-pulled.ts) saves current offers before orders. Order import can create missing offers from line items but leaves existing listings alone, since titles on old purchases may be stale.

Sync compares title and image exactly. A missing image keeps the stored one. Adding the first image alone keeps links. A changed title or replacement image clears all links because the listing may now sell something else. Offers absent from a sync are left alone.

## Requirements

Pass a `Tx` from `@wae/db` and parsed input. The contract supplies entity schemas, the kernel compares offers and `@wae/lib` supplies ids and deduplication. Use existing channel and product ids. Do not import domain packages or `@wae/allegro`.

## API

All services are async. Schema and type pairs describe the second argument. Database constraints can reject bad references.

| Export | Shape and result |
| --- | --- |
| `createOfferInputSchema`, `CreateOfferInput` | Offer insert with `id`, `channelId`, `externalId`, `title`, optional nullable `imgSrc` and optional `approved`. Supply null for an unknown image when comparing repeats. |
| `createOffer(tx, input)` | Returns `Offer`. On an id or channel/key collision, returns the stored row for the same channel, external id, title and image, even with a fresh id. Otherwise throws `conflict`. |
| `syncOffersInputSchema`, `SyncOffersInput` | `{ channelId, offers: ChannelOffer[] }`. Each entry supplies `externalId`, `title`, `imgSrc`. |
| `syncOffers(tx, input)` | Returns only created or changed `Offer[]`. Last occurrence per external id wins. Repeats return `[]`. |
| `updateAndUnlinkItemsInputSchema`, `UpdateAndUnlinkItemsInput` | `{ offerId, items: { productId, quantity }[] }` with positive integer counts. |
| `updateAndUnlinkItems(tx, input)` | Returns the resulting `Item[]`. Last quantity per product wins. Omitted links are deleted and `[]` clears all. Missing offer throws `invalidReference`. |
| `getAllOffersWithItems(tx)`, `GetAllOffersWithItemsOutput` | All offers with `items: (Product & { quantity: number })[]`. Products are flattened here. An unlinked offer has an empty list. |
| `getAllProducts(tx)` | Returns the complete local `Product[]` without refreshing WAPRO. |

## How to use

The dashboard sends the complete selection to `PUT /offer/items`.

```ts
import { db } from '@wae/db';
import { updateAndUnlinkItems, updateAndUnlinkItemsInputSchema } from '@wae/offer';
import * as v from 'valibot';

function replaceLinks(offerId: string, productId: string) {
   const input = v.parse(updateAndUnlinkItemsInputSchema, {
      offerId, items: [{ productId, quantity: 2 }],
   });
   return db.transaction(tx => updateAndUnlinkItems(tx, input));
}
```

Run the package tests from the workspace root with `pnpm vitest run --project @wae/offer`.
