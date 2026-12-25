# @wae/channel

Stores sales channels, sync progress, tracking defaults and mappings from delivery methods to ERP products. Account authorization and network requests belong to the adapter.

## Core concepts

A channel is unique by `(type, externalId)`. For Allegro the external id is the seller login. Several account names can refer to one seller. Orders keep their channel even after disconnect.

## How it works

The [API](../../apps/api/src/sync/accounts.ts) chooses one account per seller. It calls `connectChannel` after approval and `saveChannel` during normal sync. Only approval or re-enabling refreshes the connection time for an existing channel, so ordinary sync attempts cannot mask a late sync. Disconnecting the last account disables the channel. Reconnecting keeps its cursor.

The API saves the opaque cursor only after both pulls have been saved without omissions. Order import creates delivery methods. Staff map each method to the product for paid delivery. Free delivery needs no product.

## Requirements

Pass `Tx` from `@wae/db` first. Parse external input with Valibot before opening the transaction. The contract supplies entity types, the kernel parses windows and `@wae/lib` supplies ids. Do not import domain packages or `@wae/allegro`.

## API

All services return promises. The table shows resolved values. Each named schema parses the second argument. Database errors propagate.

| Service and schema | Input and result |
| --- | --- |
| `saveChannel(tx, account)`, `saveChannelInputSchema` | `{ type, externalId, name }` → `Channel`. Insert or update the name and enable. Keep `connectedAt` if already enabled. |
| `connectChannel(tx, account)`, `connectChannelInputSchema` | Same shape and result. Set `connectedAt` to now even on a repeat. |
| `disableChannel(tx, key)`, `disableChannelInputSchema` | `{ type, externalId }` → void. Set `disabledAt` to now. Missing rows are ignored. |
| `getChannels(tx)` | `Channel[]` including disabled rows, sorted by name. |
| `saveSyncCursor(tx, input)`, `saveSyncCursorInputSchema` | `{ channelId, syncCursor: string }` → void. Also stamps `lastSyncedAt`. No cursor comparison or missing-row error. |
| `changeChannelWindows(tx, input)`, `changeChannelWindowsInputSchema` | `{ channelId, cancellationWindow, retryWindow, shippingWindow }` → updated `Channel`. Missing channel throws `invalidReference`. |
| `MappedDeliveryMethod` | `DeliveryMethod` plus `channel: { name }` and `product: Product \| null`. |
| `getDeliveryMethods(tx)` | `MappedDeliveryMethod[]` ordered by product id then name, unmapped first. |
| `mapDeliveryMethod(tx, input)`, `mapDeliveryMethodInputSchema` | `{ deliveryMethodId, productId }` → `MappedDeliveryMethod`. Replace the mapping or clear with null. Unknown method or product throws `invalidReference`. |

Window strings such as `30m`, `3d`, `0` and `-1` become seconds. Zero ends immediately and minus one never ends. Defaults are one day for taking back a cancellation and three days each for retry and shipping. Existing tracking ends are recalculated when the order settles. Failure expiry uses the current default on the next check unless overridden.

## How to use

```ts
import { changeChannelWindows, changeChannelWindowsInputSchema } from '@wae/channel';
import { db } from '@wae/db';
import * as v from 'valibot';

function changeWindows(body: unknown) {
   const input = v.parse(changeChannelWindowsInputSchema, body);
   return db.transaction(tx => changeChannelWindows(tx, input));
}
```

Run the package tests from the workspace root with `pnpm vitest run --project @wae/channel`.
