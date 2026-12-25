# @wae/order

Imports channel orders and applies staff decisions about recording, cancellation, shipping, tracking, returns and refunds. The API calls adapters, saves current offers and coordinates documents. This package works on WAE's database.

## Core concepts

- A channel and its external order id identify one order. Staff actions use local ids. A position's external id identifies a purchased line, separate from the offer id.
- Order status follows the document and its refunds. Fulfillment status follows parcels, delivery and returns. A pending order can already be shipped. A recorded order can still need a parcel.
- A `PRODUCT` position holds an offer. A `DELIVERY` position holds a delivery method and one charge. A product's `quantity` preserves the highest count seen. `sourceQuantity` is what the channel has left. `removedQuantity` leaves the order, `restoredQuantity` counts what staff chose to keep, and `returnedQuantity` counts what came back. Recording freezes `chargedQuantity` and the order total.
- Tracking an order means fetching it again. A tracking number identifies a parcel. Tracking rows and import failures can exist before a local order does.
- Money is in grosze. Refunds record money staff gave back. These writes do not transfer money or create WAPRO corrections.

## How it works

### Sync and failure recovery

The [sync job](../../apps/api/src/sync/sync-channels.ts) serializes work per channel. It pushes pending changes, pulls new orders, obtains tracking input in a transaction and fetches tracked orders outside it. The [save caller](../../apps/api/src/sync/save-pulled.ts) validates each result, syncs its offers and saves each order or failure in its own transaction. New results go first and tracked results second. Data older than the stored order's source timestamp is skipped. Equal timestamps can carry new shipping facts.

If one save throws, the API tries to list it as a failure in a fresh transaction. If that fails or either pull reports `leftOut`, the cursor stays put. Replaying a pull reuses rows. Advance the cursor through the channel service only after saving both results.

| Incoming data | Applied changes |
| --- | --- |
| New full order | Skip an order with no positive quantities. Otherwise create buyer, order, positions, payments and fulfillment. Create missing offers and methods without product links. Save parcels before deciding whether a shown cancellation can take effect. |
| Existing unrecorded order, full copy | Update prices, counts, notes, payments and delivery charge. Preserve the document type chosen by staff. Keep omitted payments. Mark omitted product lines with source count zero. Update contacts and destination only before handover. |
| Recorded order | Follow source counts, cancellation, parcels, shipping and source time. Leave the document data frozen. |
| Light copy in `recordedOrders` | Apply only to an existing recorded order or one with a dismissed failure. |
| Failed check | Apply a usable light copy to a saved order. This can suffice for a recorded order or an update dismissed since the source change. Otherwise keep a failure. Ignore cancelled failures for orders never saved. |

An open failure blocks recording. Only unsaved orders expire automatically. Repeated failures keep the original start time. A failure with a source time after dismissal can reopen and restart its window. A successful full update clears the warning. Dismissing an unsaved order ends tracking. Dismissing a saved update allows recording and requests light checks during tracking.

### Cancellations

The channel shows a buyer or marketplace cancellation through `cancelledAt` and a seller cancellation through `fulfillmentStatus` equal to CANCELLED. WAE remembers them separately in `buyerCancellation` and `sellerCancellation`. `sourceCancelledAt` retains the first observed buyer date while that cancellation is present. Local `cancelledAt` and `cancelledBy` describe the actual order transition.

1. When neither cancellation is shown, clear both states. Restore a channel-cancelled order within its cancellation window **before updating parcels**. Staff cancellations require staff restoration.
2. Save positions and shipments. A cancellation can arrive with a valid parcel in the same pull. Decide handover using the resulting shipment facts.
3. Clear each absent state. On an already cancelled order count all shown cancellations. On an unsent pending order an OPEN or new cancellation cancels it and counts both shown states. COUNTED prevents a replay from cancelling a restored order.
4. A new cancellation after handover or recording stays OPEN. It reopens an overruled cancellation, clears restored counts and asks staff to decide again. While either state is OPEN or OVERRULED, product source counts are zero. Staff see a cancellation warning after shipping, a refund need on charged items, or a notice when everything is refunded already.
5. Restoring items while all source counts are zero makes present cancellations OVERRULED. Undoing all restorations reopens those states. An open cancellation can take effect at the next pull once nothing is handed over. A cancellation that disappears and comes back is new.

The [cancellation plan](../../docs/spec/remember-cancellations.md) describes the cases behind [parcel restoration](../../docs/issues/0005-parcel-empty-after-undone-cancellation.md) and [a second cancellation](../../docs/issues/0006-second-cancellation-ignored-after-overruling.md).

### Shipping and settlement

A parcel sends items when it holds something and at least one number is unmarked. Staff counts override channel counts until they agree. The [kernel](../kernel/README.md) splits unknown counts among valid parcels. Use `itemsOf` and `sentQuantity` because several parcels may carry the same pieces.

A disappearing channel number gets a channel mark unless its items came back. Staff marks survive pulls. New numbers on an already cancelled order start marked. Once the cancellation ends and the order is active, channel marks on present numbers clear. An incoming parcel can match a staff parcel by number.

A changed pre-shipping status applies while the order is active and nothing is handed over. An unchanged channel status leaves staff's choice alone. After changes, settlement recalculates refund status, removals, the unfrozen total, shipping status, dates and tracking. A parcel, hand delivery or return can hold items in the order. The document holds charged items until refund.

Tracking normally runs until all pieces are sent, then through the shipping window from the latest sending parcel or shipment start. Channel cancellation uses its own window. Staff cancellation, delivery, full return or recorded orders with cancelled shipping end normal tracking. Open failures keep it running. A staff window of zero or minus one takes priority. See the [legacy order tracking issue](../../docs/issues/0001-old-recorded-orders-come-back.md) before converting data.

### Recording and refunds

The [record endpoint](../../apps/api/src/order/record.ts) requires exactly one matching document request per order. It probes WAPRO, then runs `recordOrders`, invoice approval and finally receipt creation in one SQLite transaction. Compare pending orders against what staff saw using `recordingCopyOf`. Do not remake the submitted copy from fresh data. Already recorded orders skip the comparison. Document services check repeat numbers independently.

A refund batch uses one creation time. A product refund accounts for pieces already gone, removes unsent pieces and records sent pieces as returned. A return alone moves no money. A product or delivery refund is capped by the remaining charge and total. Compensation uses paid money less previous refunds and never changes order status. Only product and delivery refunds count toward fully refunded. See [order architecture](../../docs/architecture/orders.md) for examples.

## Requirements

Pass a Drizzle `Tx` from `@wae/db` first. Validate outside input with Valibot before calling services. Use contract shapes and kernel rules. Never nest transactions or call a sales channel inside one. Do not import domain packages or `@wae/allegro` here. The API supplies their data and reloads changed orders after commit.

## API

All services return promises. Each schema below parses the second argument. Dates in query schemas start as ISO timestamp strings. Window schemas trim duration strings such as `12h`, `0` or `-1` and output seconds. Nullable windows use null for the channel default.

Missing required orders, channels, failure rows, tracking numbers, shipments or position lookups throw `invalidReference`. Disallowed actions, including a refund or parcel edit for a position outside the order, throw `businessRuleViolation`. Stale recording data and conflicting refund retries throw `conflict`. Database errors propagate. Full reads parse `fullOrderSchema` and can throw `ValiError`. Let failures abort the transaction.

### Imports, tracking and pushes

| Service and schema | Argument and resolved value |
| --- | --- |
| `saveChannelOrders(tx, input)`, `saveChannelOrdersInputSchema`, `SaveChannelOrdersInput` | `{ channelId, orders, recordedOrders, failures }` with the three required arrays from `ParsedOrders`. Processes them in that order. Returns void. Requires an existing channel. Throws `Error` if a line's offer cannot be found after insertion. |
| `ordersToTrack(tx, input)`, `ordersToTrackInputSchema` | `{ channelId }` → `TrackOrdersInput`. Dismisses expired unsaved failures first. Returns active external ids with source dates and `recorded` flags. Unknown channel is invalid. |
| `setTrackingWindow(tx, input)`, `setTrackingWindowInputSchema` | `{ orderId, window }` → `[orderId]`. Stores the override and settles. |
| `setDismissWindow(tx, input)`, `setDismissWindowInputSchema` | `{ failureId, window }` → void. Only unsaved orders. Expiry is evaluated separately. |
| `dismissFailure(tx, input)`, `dismissFailureInputSchema` | `{ failureId }` → void. Keeps the first dismissal on repeat. |
| `OrderToPush`, `ordersToPush(tx, input)`, `ordersToPushInputSchema` | `{ channelId }` → `OrderToPush[]` oldest request first. Each has `{ orderId, pushNeededAt: Date, push: FulfillmentPush }`. Empty when none match. |
| `savePushedOrders(tx, input)`, `savePushedOrdersInputSchema` | `{ sent, pushed, failures }` → void. Pass the original rows as `sent` and the adapter result alongside them. |

Changes needing a push stamp `pushNeededAt` in the same transaction. One snapshot covers all pending edits. Partial shipment pushes SHIPPED. Staff cancellation or recorded orders with cancelled shipping push CANCELLED. Delivery by hand and returns give a null status. The API sends after commit and retries on sync. Accepted numbers become present on the channel. Accepted CANCELLED counts the seller state, pre-shipping statuses clear it, and SHIPPED or null leave it alone. Clear the request only for a matching timestamp and either acceptance of all new numbers with a pushed result or a permanent refusal.

### Reads

| Service and schema | Argument and resolved value |
| --- | --- |
| `getOrders(tx, ids)`, `getOrdersInputSchema` | UUID array → matching `FullOrder[]`. Missing ids give no row. Positions, shipments and refunds are ordered by id. |
| `getWorklist(tx, input)`, `getWorklistInputSchema` | `{ finishedSince: Date }` → pending orders, orders recorded or cancelled since that instant and tracked recorded orders with unsent shipping statuses. Returns `FullOrder[]`. Mirrors `isOnWorklist`. |
| `getFinishedOrders(tx, input)`, `getFinishedOrdersInputSchema` | `{ from?: Date, to?: Date }` → `FullOrder[]` by recording or cancellation time, inclusive, defaulting to the epoch and no upper bound. |
| `getOrdersToRefund(tx)` | `FullOrder[]` with a positive-price refund need, regardless of recording time. |
| `getImportFailures(tx)`, `OpenImportFailure` | Undismissed failures newest first. Each is an `ImportFailure` plus `channel: { type, name, retryWindow }`, nullable `orderId` and boolean `isRecorded`. |

### Staff changes

These resolve to local order id arrays for reloading. Counts for edits are nonnegative **totals**. Refund quantities are additional pieces. Repeating a completed move returns the requested distinct ids.

| Service and schema | Second argument and rules |
| --- | --- |
| `recordOrders(tx, copies)`, `recordOrdersInputSchema` | Nonempty `RecordingCopy[]` with distinct order ids. Refuses changed pending copies, open failures, empty or suspended shipping and invalid transitions. Freezes charged quantities. |
| `cancelOrders(tx, ids)`, `cancelOrdersInputSchema` | Nonempty UUID array. Pending only, with nothing handed over. Counts present cancellations. |
| `restoreOrders(tx, ids)`, `restoreOrdersInputSchema` | Nonempty UUID array. Returns cancelled orders to pending and preserves cancellation memory. |
| `changeRequiredDocumentType(tx, input)`, `changeRequiredDocumentTypeInputSchema` | `{ orderId, requiredDocumentType }`. Staff choice survives imports. Pending only except an identical saved staff choice. |
| `changeShippingStatus(tx, input)`, `changeShippingStatusInputSchema` | `{ orderId, status }` with PENDING, PREPARING, READY or SUSPENDED. Requires shipping, remaining items and no cancellation or handover. |
| `markTrackingNumbers(tx, input)`, `markTrackingNumbersInputSchema` | `{ ids, marked: boolean }`. Nonempty tracking number **row ids**. False unmarks. Cannot change a cancelled order or a parcel holding returned items. |
| `setShipmentItems(tx, input)`, `setShipmentItemsInputSchema` | `{ shipmentId, items: { positionId, quantity }[] }`. Nonempty, unique positions. Omitted lines stay. Only own products up to remaining counts. Undo returns first. Cancelled, delivered or returned orders block changes. |
| `setDelivered(tx, input)`, `setDeliveredInputSchema` | `{ orderId, delivered: boolean }`. Hand delivery needs items and no valid shipment. Undo returns before clearing it. |
| `setReturnedItems(tx, input)`, `setReturnedItemsInputSchema` | `{ positions: { positionId, quantity }[] }`. Nonempty product list. At most the greater of sent and already returned. Lower totals correct mistakes. |
| `restoreItems(tx, input)`, `restoreItemsInputSchema` | `{ positionId, quantity }`. Keep cancelled or refunded pieces up to `restorableQuantity`. Zero undoes. Cannot restore pre-recording removals after recording. Refunds stay. |
| `refundOrder(tx, input)`, `refundOrderInputSchema` | `{ orderId, refunds: { id, positionId, amount, quantity? }[] }`. Nonempty. Positive grosze. Null position for compensation. Product requires a count, zero for further payment on previously refunded pieces. Other counts ignored. Use a fresh UUID per real refund and the same id and data for retries. |

## How to use

Validate a staff change and reload after commit. The API then schedules pushes for orders with pending changes.

```ts
import { db } from '@wae/db';
import { getOrders, restoreItems, restoreItemsInputSchema } from '@wae/order';
import * as v from 'valibot';

async function keepItems(body: unknown) {
   const input = v.parse(restoreItemsInputSchema, body);
   const ids = await db.transaction(tx => restoreItems(tx, input));
   return db.transaction(tx => getOrders(tx, ids));
}
```

Inside the API's per-channel queue, preserve the snapshot across the network call.

```ts
import type { SalesChannelAdapter } from '@wae/contract';
import { db } from '@wae/db';
import { ordersToPush, savePushedOrders, savePushedOrdersInputSchema } from '@wae/order';
import * as v from 'valibot';

async function push(channelId: string, adapter: SalesChannelAdapter) {
   const sent = await db.transaction(tx => ordersToPush(tx, { channelId }));
   if (!sent.length) return;
   const answer = await adapter.pushFulfillment({ orders: sent.map(row => row.push) });
   const input = v.parse(savePushedOrdersInputSchema, { sent, ...answer });
   await db.transaction(tx => savePushedOrders(tx, input));
}
```

Run the package tests from the workspace root with `pnpm vitest run --project @wae/order`.
