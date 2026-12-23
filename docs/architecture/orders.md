# Order architecture

Status: built. An interactive view of the tables and the flow: `orders-explorer.html`. Branch: `refactor/channel-independent-core`.

## Principles

- The core (orders, payments, shipping) doesn't know any sales channel. It never imports an adapter, and an adapter never imports the core: they share only the contract (`@wae/contract`) and its helpers (`@wae/kernel`).
- Every channel (Allegro, another marketplace, our own shop) has an adapter that translates its orders into `ChannelOrder`.
- Our own shop is a separate system and just another adapter. WAE only imports orders; it never creates them.
- **WAE is master.** It always shows the status it decided. The channel's statuses are followed only when they change, and only where the rules below allow it.
- The adapter reports what is on the channel. The core decides what to apply.
- Statuses that follow from facts are calculated, not set: shipping from shipments, returns and removals; refunded from refunds.
- Nothing is deleted: it gets a status, a mark or a date. That includes shipments, tracking numbers and positions.
- The app generates all ids (UUIDv7, `newId()` from `@wae/lib`) before inserting; the tables have no default. No autoincrement, no `clientTag`.
- Every service is safe to repeat. The same data gives the saved result and changes nothing; different data is a conflict. Refunds bring their id from the caller, because two equal ones can both be real. Restored and returned items are sent as a total, so they need no id.
- Money is an integer in grosze.

```
Allegro ───────────┐                 pullNewOrders ─┐
Other marketplace ─┼─ adapter ─┤     trackOrders ───┼─→ saveChannelOrders() → database → WAPRO
Own shop ──────────┘           └──── pushFulfillment ←── staff changes in WAE
```

## Adapter contract

```ts
type SalesChannelAdapter = {
   // Orders that became ready, or changed, since the cursor.
   pullNewOrders: (input: { cursor: string | null }) => Promise<{
      orders: ChannelOrder[];
      failures: ImportFailure[];
      offers: ChannelOffer[];
      nextCursor: string;
   }>;

   // The current state of the given orders: the core passes the rows of
   // tracked_orders, each saying whether the order is recorded. The adapter
   // never reads the database.
   trackOrders: (input: { orders: TrackedOrder[] }) => Promise<{
      orders: ChannelOrder[];
      failures: ImportFailure[];
      offers: ChannelOffer[];
   }>;

   // Tells the channel what staff changed. The adapter sends what its channel
   // accepts, at the pace it allows. An order in neither list wasn't sent.
   pushFulfillment: (input: { orders: FulfillmentPush[] }) => Promise<{
      pushed: { externalId: string; status: FulfillmentPush['status'] }[];
      failures: { externalId: string; reason: string; retryable: boolean }[];
   }>;
};

type FulfillmentPush = {
   externalId: string;
   status: ChannelFulfillmentStatus | 'SHIPPED' | 'CANCELLED' | null; // CANCELLED = staff cancelled it; null = leave it
   invalidTrackingNumbers: string[]; // channel numbers staff marked
   validTrackingNumbers: string[];   // channel numbers that aren't marked
};

type TrackedOrder = {
   externalId: string;
   sourceUpdatedAt: Date;
   recorded: boolean; // check only what WAE still uses; return it in recordedOrders
};
type ImportFailure = { externalId: string; sourceUpdatedAt: Date; reason: string };
type ChannelFulfillmentStatus = 'PENDING' | 'PREPARING' | 'READY' | 'SUSPENDED';
```

### pullNewOrders

- Uses a cursor on the channel's own date. Each pull starts 10 minutes before it, because a channel may show a change later than its date says; saving an order twice is harmless. The cursor always moves forward: every order it passes is imported, failed, or not ready yet (and comes back once it's ready, because its date changes).
- Returns orders that are ready to be processed, whatever their shipping status. An order whose shipping is already cancelled is imported as cancelled. Orders that aren't ready aren't imported.
- Also returns orders WAE already has, when their date moved past the cursor. They go through the same save as tracked orders.

### trackOrders

- Fetches exactly the orders it's given, by ranges of the channel's own date. It doesn't know why they're tracked, or where the list came from. The adapter decides which date, and builds the ranges with `chunkRanges()` from `@wae/lib`.
- **`chunkRanges()`:** sort the dates. Neighbours closer than a minimum gap share a range. While there are more than the maximum number of ranges, join the two with the smallest gap. Result: at most N ranges, leaving out the largest gaps.
- The core reads `tracked_orders` for the channel and passes the rows that haven't ended (`until`).
- **Recorded orders, and saved ones whose failure is dismissed, get a lighter check** (`recordedChannelOrderSchema`): only position ids and quantities, shipments and the shipping status, because everything else is frozen. A recorded order with a broken total still updates its shipping. The adapter returns them in `recordedOrders`.
- `pullNewOrders` can't know which orders are recorded, so it checks everything. The core doesn't list its failures for recorded orders: their order data is frozen. It only moves the date in `tracked_orders`, so the next `trackOrders` finds the order and brings its shipping changes.

### tracked_orders

The list of channel orders to fetch again. A row points at the channel's order, so a failed import (not an order in WAE yet) is tracked the same way as a saved order. Rows stay when tracking ends: only `until` is set. They know the channel's latest date, which `trackOrders` needs, and what staff chose.

| Order | Tracked |
|---|---|
| Staff chose (`window`): `0`, or `-1` | Never, or always. This comes before everything below |
| Its last update failed, and isn't dismissed | No end |
| At least one item isn't in a valid shipment | No end |
| Every item is in a valid shipment | Until the latest one + shipping window (default `3d`, until courier tracking exists), or staff's own `window` |
| The channel cancelled it | Until `cancelledAt` + cancellation window (default `1d`) |
| Staff cancelled it, fully refunded, `RETURNED` or `DELIVERED` | Ended |
| Not in WAE, its import fails | Until it passes or is dismissed |

**Windows** are in seconds: `0` = over at once, `-1` = never over. Only `windowEnd()` of `@wae/kernel` reads them. The channel has the defaults; an order (`tracked_orders.window`) and a failed import (`import_failures.dismissWindow`) can have their own, and empty means the default. Staff's choice lasts through any later change.
| The order is seen again by a pull | The rules above apply again, so it may come back |

### pushFulfillment

- Needed when staff change the shipping status, mark tracking numbers, deliver by hand, cancel an order (`CANCELLED`) or restore one (the status before shipping again). WAE saves the change whether or not the channel accepts it.
- **The core remembers, the adapter sends.** The service that saves the change also sets `fulfillments.pushNeededAt`, in the same transaction. The adapter knows the channel's limits and what it accepts, but never what is still to be sent.
- The API pushes in the background, so staff don't wait for the channel. Every sync first pushes what is left, e.g. after a failure, a restart, or connecting the account again.
- `ordersToPush()` gives each order's current state, not a list of changes: ten changes of one order are one push. `savePushedOrders()` clears `pushNeededAt` once the channel accepted or refused it, unless staff changed the order again meanwhile.
- `retryable: false` = the channel refused this order and would again: it's logged and not sent any more.
- A channel's pushes and pulls run one after another (`oneAtATime()`). Otherwise a pull that read the old status before a push would save it after.
- Once the channel accepts `CANCELLED`, it's last seen (`channelStatus`), like any status it accepts: a pull that still shows our own cancellation doesn't cancel an order staff restored.

### Allegro

One adapter per account: `createAllegroAdapter(accountName)`.

- **Ready:** the order's `status` is `READY_FOR_PROCESSING`.
- **Date for the cursor and the ranges:** Allegro's `updatedAt`. It changes only with the order's `status`, never with `fulfillment.status` or seller notes. Allegro can filter on it (`updatedAt.gte`, `updatedAt.lte`).
- **Cancelled:** by the buyer or Allegro when the order's `status` is `CANCELLED` (final on Allegro) or no items are left; by the seller when `fulfillment.status` is `CANCELLED` (can be taken back). Allegro gives no date, so `cancelledAt` is when the adapter saw it.
- **Shipping status:** `NEW` → `PENDING`, `PROCESSING` → `PREPARING`, `READY_FOR_SHIPMENT` and `READY_FOR_PICKUP` → `READY`, `SUSPENDED` → `SUSPENDED`. `SENT`, `PICKED_UP` and `RETURNED` are ignored: WAE decides those from tracking numbers and returns.
- **Shipments:** one per Allegro tracking number (`/order/checkout-forms/{id}/shipments`), holding the items Allegro lists for it. Allegro lists items without quantities, so a shipment holds whole positions. Orders whose `shipmentSummary` says `NONE` aren't asked for. If an order's parcels can't be read, the order fails: without them WAE would think they were removed.
- **Pushing:** one `PUT /order/checkout-forms/{id}/fulfillment` per order, 5 at once; Allegro has no request for several. `PENDING` → `NEW`, `PREPARING` → `PROCESSING`, `READY` → `READY_FOR_SHIPMENT`. The app needs the permission `allegro:api:orders:write`. Marked tracking numbers aren't sent: Allegro can only add a number. So when staff mark the last valid one the order becomes `NEW`, and `SHIPPED` (valid again) becomes `SENT`, unless Allegro already shows `SENT`, `PICKED_UP` or `RETURNED`: the adapter asks first.
- **Limits:** 9000 requests a minute for the whole app (Client ID), all accounts together; going over blocks it for a minute. After a 429 every request waits a minute and the refused one is tried once more. A second 429 stops the push (the rest goes with the next sync) or fails the pull (nothing is wrong with the orders).
- Pages are fetched by date, not by offset, so an order changing between two pages can't make us skip another one.
- `placedAt` is the earliest `lineItems.boughtAt`.
- A guest (`buyer.guest`) has no `buyerExternalId`. For others it's the login, because that's what staff see.
- `price` already includes discounts. `EXTENDED_TERM` (a later due date) is `POSTPAID`.
- Paid extra services and bottle deposits are only in Allegro's total, not in the positions we read, so those orders fail the total check.

## ChannelOrder

In code this is a valibot schema, with the types derived from it.

```ts
type ChannelOrder = {
   externalId: string;
   placedAt: Date;                        // when the buyer ordered
   sourceUpdatedAt: Date;                 // the channel's date, as the adapter uses it
   cancelledAt: Date | null;              // by the buyer or the channel; null = not cancelled
   paymentType: 'PREPAID' | 'POSTPAID';   // when the buyer pays, not how

   buyer: Contact & {
      externalId: string | null;          // null = guest
      address: Address | null;            // null = the channel sent none
   };
   recipient: Contact & { address: Address };

   delivery: {
      method: { externalId: string; name: string };
      cost: number;                       // after discounts, 0 = free
      packages: number;
      pickupPoint: PickupPoint | null;    // null = delivered to the recipient's address
   };

   positions: {                           // none left = cancelled
      externalId: string;                 // this row in this order
      offerExternalId: string;            // the offer that was bought
      title: string;
      imgSrc: string | null; // null = the channel gave none
      quantity: number;                   // what's left on the channel; 0 = removed
      unitPrice: number;                  // for one piece, after discounts
   }[];

   shipments: {
      externalId: string;
      trackingNumbers: { number: string; carrier: string }[];
      positionExternalIds: string[];      // what the parcel carries
   }[];

   payments: {
      externalId: string | null;          // null = no id, e.g. cash on delivery
      status: PaymentStatus;
      amount: number;
      paidAt: Date | null;                // null = not paid yet
   }[];

   fulfillmentStatus: ChannelFulfillmentStatus | 'CANCELLED' | null; // CANCELLED = by the seller; null = nothing we follow
   requiredDocumentType: 'RECEIPT' | 'INVOICE';
   total: number;                         // what the buyer pays
   buyerNote: string | null;
   sellerNote: string | null;
};
```

`Contact`, `Address` and `PickupPoint` are as in step 2.

Checked on import, but only for data WAE still uses (see "Saving"):

- `total` = every `unitPrice × quantity` + `delivery.cost`, while items are left. `orders.total` also has the items staff restored.
- buyer and recipient each have a full name or a company name
- an order without items left is cancelled
- position `externalId`s are unique within the order, and shipments only name positions of the order

The core turns `delivery.cost` into a `DELIVERY` position.

## Saving

`saveChannelOrders(channelId, result)` saves the result of both pulls. One job runs `pullNewOrders`, then `trackOrders`, outside any transaction, then saves both results in one transaction. The later copy of an order wins.

### What is applied, and when

| Data | Until the order is shipped | After shipping, until recorded | After recording |
|---|---|---|---|
| Positions, prices, quantities, total | Copied | Copied | Ignored; a position the channel removes shows "Refund needed" |
| Delivery positions | Copied | Copied | Ignored |
| Buyer, recipient, address, pickup point, delivery method | Copied | Ignored, staff edit by hand | Ignored |
| Notes, invoice request | Copied (invoice request unless staff chose) | Copied | Ignored |
| Payments | Copied | Copied | Ignored, until refunds are connected |
| Cancellation | See below | Shown on the order card, staff decide | "Refund needed", staff decide |
| Shipping status before shipping | By last seen, see below | | |
| Shipments and tracking numbers | Always | Always | Always |

### Cancellation by the channel

An order without items left and a cancelled order are the same thing. Adapters must report an order without items as cancelled (the contract checks it), and the core stores a cancellation it can't carry out as "nothing left" (`sourceQuantity` 0).

There are two cancellations, remembered apart, so that ours never hides the buyer's:

| Whose | In `ChannelOrder` | Remembered in |
|---|---|---|
| The buyer's, or the channel's own | `cancelledAt` | `orders.sourceCancelledAt`; pushes never touch it |
| The seller's: ours, or made in the channel's panel | `fulfillmentStatus: 'CANCELLED'` | `fulfillments.channelStatus`, like every shipping status |

- **Order `PENDING`, nothing handed over:** cancelled, `cancelledBy` = `CHANNEL`. Each cancellation counts once, so an order staff restored stays restored.
- **Something handed over, not recorded:** nothing is left (`sourceQuantity` 0), and the order card says it was cancelled (`isCancelledAfterShipping()`). It isn't remembered, so once staff mark the shipment or clear the delivery, and the channel still shows it, the order is cancelled. Recorded instead, it shows "Refund needed" at once.
- **Recorded:** nothing is left, so it shows "Refund needed". Only staff refund.
- **Staff cancelled it, then the buyer too:** stays cancelled by staff, and the order card says so.
- **Taken back** (neither cancellation is shown any more) within the cancellation window: the order is restored, but only if the channel cancelled it. A window of `0` = never, `-1` = always. After hand-over or recording, the items simply count as there again.
- **Never in WAE and without items:** not imported.

### Last seen

`fulfillments.channelStatus` is the shipping status last seen on the channel.

- The channel shows something different from last time → the channel changed it, which is newer than anything WAE saw. WAE takes it, if nothing is handed over and the order isn't cancelled.
- The channel shows the same as last time → WAE's status stays, also when staff changed it in the meantime.
- After `pushFulfillment`, `channelStatus` becomes what the channel accepted. If it didn't, the channel still shows the same as last time, so staff's change stays.
- No last seen yet (a new or migrated order) → WAE takes the channel's status.

### Positions removed by the channel

The channel lowering a quantity, or removing a position, is stored on the position as `removedQuantity`. Nothing is deleted.

- **Not recorded yet, shipped or not:** the items are removed: not in `total` and not on the receipt, unless staff restore them before recording.
- **Recorded:** WAE changes nothing but shows **"Refund needed"**, shipped or not, and staff confirm it with a normal refund. Items handed over are recorded as returned (staff can lower that), the others are removed. WAE never refunds by itself: `REFUNDED` is final, while a warning goes away when the buyer takes it back.

**The delivery:** when the channel removed **all** items, the form for confirming the refund also offers the delivery, ticked by default, unless it's refunded already or was free. Staff untick it to refund the items only.

- **Items and delivery:** one `refunds` row per removed position and one for the delivery with the same date, in one transaction → `REFUNDED`.
- **Items only** → `PARTIALLY_REFUNDED`, even if every item came back and shipping is `RETURNED`: the order status is about money, shipping is about items. Staff can refund the delivery later.
- When only some items were removed, the delivery isn't offered. Staff can refund it as usual.

"Refund needed" is calculated (`isRefundNeeded()` in `@wae/kernel`), not stored: `quantity − sourceQuantity − removedQuantity − restoredQuantity − refundedQuantity > 0`, while the order is `RECORDED` or `PARTIALLY_REFUNDED`. `sourceQuantity` is what the channel had left the last time; `refundedQuantity` counts refunded items that were handed over. So a refund clears it, and so does the channel putting the items back. Free items (`unitPrice` 0) don't count: there's nothing to refund.

**Staff restore removed items** (`restoreItems()`), only while the order is `PENDING`. The items move from `removedQuantity` to `restoredQuantity`: they're shipped and on the receipt, and `total` goes up by their price.

- Later pulls don't remove them again: before recording, `removedQuantity = quantity − sourceQuantity − restoredQuantity`. If the channel puts them back, `restoredQuantity` goes down by itself.
- After recording they don't count as removed by the channel, so they aren't "Refund needed".
- The input is how many are restored in total, so repeating it changes nothing and `0` undoes it.

### Tracking numbers

- A number has a source: `CHANNEL` or `STAFF`. Staff can't add numbers yet; that comes with sending them to the channel.
- **The channel** marks only its own numbers, and only when one **disappears** (it was there last time, now it isn't). If it comes back, the mark is undone, but only if the channel made it.
- **Staff** can mark and unmark any number. Marking a shipment marks all its numbers. A channel number marked or unmarked by staff is sent to the channel.
- A number marked by staff stays marked, even if the channel still has it.
- **Once items of a shipment have been returned,** neither staff nor the channel can mark its numbers: a return proves the parcel was handed over. If staff undo the return, the next pull marks a number that's gone from the channel.
- Staff can't mark or unmark numbers while the order is `CANCELLED` (restore it first).
- **A new channel number on a cancelled order** is saved already marked by the channel, so the order stays cancelled. The order card shows it; after restoring the order, staff can unmark it.

### Failures

- **An order fails a check:** skip it, save the rest, and show it with its reason in `import_failures`. A saved order with a failure that isn't dismissed can't be recorded, because WAE's copy is outdated.
- **An order that never got into WAE** is fetched again until it's dismissed: by staff, or by itself after the retry window (default `3d`). Staff can change that time per order, or switch it off.
- **A saved order is never dismissed by itself.** Its warning stays until an update works or staff decide, so nobody ships or records an outdated copy because time passed.
- **A cancelled order that was never in WAE and fails the checks is ignored:** usually the buyer never chose a delivery. The adapter marks such a failure as `cancelled`, and the core decides, because only it knows its orders.
- **A dismissed failure stays dismissed** until the order changes on the channel after the dismissal.
- **Dismissing** means the order is invalid, or, for a saved one, that WAE's copy is good enough: it can be recorded again, e.g. when it always fails because of Allegro's paid extras. A saved order is still tracked, but like a recorded one: only shipping, removals and cancellation are followed.
- **Seen again** (it changed on the channel after it was dismissed): it goes through the same flow. Passes → saved and its failure deleted. Fails → back on the list, window restarted.

### Other rules

- **Staff chose the document type themselves:** imports leave it alone (`documentTypeSetByStaff`).
- **Data older than what is stored** (`sourceUpdatedAt`) is ignored.
- **Unknown offers** are created, without products. Known ones aren't changed.
- **A new delivery method:** saved without a product. Orders with paid delivery can't be recorded until someone maps it.
- Orders and the channel's cursor are saved in one transaction.

## Statuses

### Order: has the document been issued?

```
 PENDING ──record──→ RECORDED ──refund──→ PARTIALLY_REFUNDED ──refund──→ REFUNDED
  ↑   │                  └──────────────────refund──────────────────────────↑
  │   │ cancel
  │   ↓
 CANCELLED
   restore
```

| Move | Who | Conditions | Also happens |
|---|---|---|---|
| **record**: `PENDING` → `RECORDED` | Staff | No failure (or it's dismissed), shipping not `SUSPENDED`, at least one item left, offers and paid delivery mapped to products, fiscal or invoice number given | Receipt or invoice saved, `recordedAt` set |
| **cancel**: `PENDING` → `CANCELLED` | Staff or channel | Nothing handed over | `cancelledAt` and `cancelledBy` set; shipping becomes `CANCELLED` |
| **restore**: `CANCELLED` → `PENDING` | Staff, always. The channel within its window, if it cancelled the order | | `cancelledAt` and `cancelledBy` cleared |
| **refund** | Staff, later also the channel | `RECORDED` or `PARTIALLY_REFUNDED` | See "Refunds and returns" |

- One function changes the status and rejects every other move. `moveBlocker()` in `@wae/kernel` says what keeps an order from a move, for the services and the web app. Repeating a move the order already made changes nothing, so creating a document checks for an existing one itself. Transactions run one at a time, so of two simultaneous calls only one records an order.
- `REFUNDED` is final. A correction document in WAPRO is future work.
- A shipped or delivered order can't be cancelled: staff mark its shipments, or clear the delivery, first.
- **A returned order can be recorded.** The receipt may already be printed, or still has to be declared. Then it's refunded.
- Invoices follow the same path, but WAE only checks that they exist in WAPRO.

**Recording depends only on WAE's own data:** it never asks the channel first. Items the channel removed since the last pull are recorded too, and handled as removed after recording.

Recording a batch is all or nothing:

```
open our transaction
  mark the orders RECORDED
  open the WAPRO transaction
    create the receipts, save them in our database
  WAPRO commits
our database commits
```

- Every write of ours, except the commit itself, happens before WAPRO commits. An error up to then rolls back both databases.
- **If the app dies between the two commits,** the receipts exist in WAPRO but the orders still look pending. Recording again finds them: every receipt has a SYSTEM block in its notes with `orderId` and `channelOrderId`. Our database is the source of truth, so WAE looks there first, and in WAPRO only when it has no receipt of its own.

  | Receipts in WAPRO whose notes mention the order | What happens |
  |---|---|
  | None, or staff removed the block | A new one is created |
  | One, with the order's total | It's used, nothing is created |
  | One, with another total, a damaged block or not approved yet | Refused; staff fix it in WAPRO |
  | Several (WAPRO copies the notes with a receipt) | Refused, with their numbers |

- **Staff can use a receipt they made in WAPRO** by giving its number (`number` in `createReceipts()`; "Use a receipt from WAPRO" in the order's menu). WAE creates nothing then. It checks that the receipt exists, is for the order's total and belongs to no other order, here or by its SYSTEM block. The order's products don't have to be linked.
- **Receipts are made by WAPRO's own API:** `Api_InvoiceDocumentHeaderAdd`, `…PositionAdd` for each item, `…Accept`. A refused call rolls back the whole transaction. Its rights are in `install.sql`. The cash register is the one set for the user in WAPRO.
- The WAPRO package saves through a callback, `recordReceipts(receipts, save)`: it commits only after `save` succeeds.
- **Transactions run one at a time** (a queue in `createDb`), because SQLite has one writer and recording waits for WAPRO. So nothing calls a channel inside a transaction, or opens a transaction inside another.
- No `RECORDING` status: within one transaction nobody else could see it.

### Shipping: where are the items?

`PENDING`, `PREPARING`, `READY`, `SUSPENDED`, `SHIPPED`, `PARTIALLY_RETURNED`, `RETURNED`, `CANCELLED`. `DELIVERED`. Later, with courier tracking: `PARTIALLY_DELIVERED`.

Calculated by one function after every change, first matching row wins:

| Situation | Status |
|---|---|
| Nothing handed over, and the order is `CANCELLED` or all its items are removed | `CANCELLED` |
| Nothing handed over | `PENDING`, `PREPARING`, `READY` or `SUSPENDED`: set by staff or the channel (last seen) |
| Every handed-over position fully returned | `RETURNED` |
| Something returned | `PARTIALLY_RETURNED` |
| Delivered without a shipment | `DELIVERED` |
| Otherwise | `SHIPPED` |

- **Handed over** = held by a valid shipment, or every item not removed once the order is delivered without a shipment.
- **Delivered without a shipment:** staff set it for an order the buyer received without a parcel, e.g. picked up in person (`deliveredAt`). Staff can set it only while there's no valid shipment. A shipment that becomes valid later (a new channel number, or staff unmark one) doesn't clear it: staff saw the handover, so the order stays `DELIVERED`. Staff can clear it if it was a mistake. Later, courier tracking sets `DELIVERED` for shipped orders too.

- **A shipment is valid** while at least one of its numbers isn't marked.
- **Falling back:** when nothing is handed over any more, or a cancelled order is restored, shipping becomes `PENDING`. The status set before shipping was replaced, so there's nothing else to return to. Staff or the channel move it on from there.
- **Removed items aren't expected back:** `RETURNED` means every handed-over item that wasn't removed came back.
- Only `PRODUCT` positions are shipped or returned; delivery isn't an item.
- Several shipments may hold the same positions, e.g. a parcel sent again. Staff can change which positions a shipment holds at any time; shipments only serve this calculation.
- `SUSPENDED` = on hold; the order can't be recorded.
- `shippedAt` is when the first valid shipment appeared.

### Payment: where is the money?

`PENDING`, `PAID`, `CANCELLED`: money coming in only. Refunds are in `refunds`. Cash-on-delivery payments stay `PENDING` for now. Receipts don't depend on the payment status.

## Refunds and returns

Both belong to positions and are independent of each other and of shipments. Staff enter what actually happened.

- **`refunds` is the only place for money given back.** Payments only record money coming in.
- **`refunds`:** money given back. `positionId` = an item or a delivery; empty = compensation.
  - **Caps:** all refunds of one position together are at most what was charged for it (`chargedQuantity × unitPrice`). All item and delivery refunds together are at most the order's `total`. Both leave out items removed before recording. Compensation is at most what was paid, minus the item and delivery refunds already made. An item or delivery refund isn't lowered by compensation given earlier: the buyer is owed it either way. An unpaid cash-on-delivery order leaves no room for compensation.
  - An item refund is at most the price of the items it refunds (`quantity` × `unitPrice`), so its amount and its quantity can't contradict each other.
  - Compensation doesn't change the order status.
  - The order status: item and delivery refunds add up to `total` → `REFUNDED`; any refund of an item or delivery → `PARTIALLY_REFUNDED`.
- **`returnedQuantity`:** how many items of a position came back, refunded or not. Staff set the total (`setReturnedItems()`), so repeating it changes nothing and a lower number undoes it.
- **Refunding an item that was handed over** also records it as returned. Staff can lower that number.
- **Refunding an item that wasn't handed over** removes it (`removedQuantity`), as a cancellation would.
- Staff may record a return before the refund. The refund then keeps it.

### The three cases

1. **Shipped, but the courier hasn't picked it up:** staff mark the shipment. The items are no longer shipped, and the status is calculated again.
2. **Came back** (not collected, or wrong address):
   - recorded → refund → `RETURNED` or `PARTIALLY_RETURNED`;
   - not recorded → staff record it and refund, or mark the shipment and cancel;
   - wrong address → staff mark the shipment, and it falls back to `PENDING` to `SUSPENDED`, or `SHIPPED` if another valid shipment exists.
3. **The buyer asks for a refund:** staff decide whether the items came back, then refund (recorded) or cancel (not recorded, nothing shipped).

## Tables

Every table except `items` has a text `id` (UUIDv7). New tables also have `createdAt` and `updatedAt`.

| Table | Columns besides `id` | Unique |
|---|---|---|
| `channels` | `type`, `externalId` (the account), `name`, `syncCursor?`, `lastSyncedAt?`, `disabledAt?`, `cancellationWindow` (`1d`), `retryWindow` (`3d`), `shippingWindow` (`3d`) | `type` + `externalId` |
| `orders` | see below | `channelId` + `externalId` |
| `positions` | `orderId`, `kind` (`PRODUCT`, `DELIVERY`), `offerId?`, `deliveryMethodId?`, `externalId?`, `title`, `imgSrc?`, `quantity`, `unitPrice`, `removedQuantity`, `restoredQuantity`, `sourceQuantity?`, `chargedQuantity?`, `refundedQuantity`, `returnedQuantity` | `orderId` + `externalId` |
| `payments` | `orderId`, `externalId?`, `status`, `amount`, `paidAt?`, `cancelledAt?` | `orderId` + `externalId` |
| `fulfillments` | `orderId`, `status`, `channelStatus?`, `pushNeededAt?`, `recipientId`, `deliveryMethodId`, `pickupPointId?`, `packages`, `shippedAt?`, `deliveredAt?`, `returnedAt?`, `cancelledAt?` | `orderId` |
| `shipments` | `orderId`, `externalId?` | `orderId` + `externalId` |
| `shipment_positions` | `shipmentId`, `positionId` | both |
| `tracking_numbers` | `shipmentId`, `number`, `carrier`, `source` (`CHANNEL`, `STAFF`), `onChannel`, `markedAt?`, `markedBy?` (`CHANNEL`, `STAFF`) | `shipmentId` + `number` |
| `refunds` | `orderId`, `positionId?` (empty = compensation), `amount` | |
| `contacts` | `firstName?`, `lastName?`, `companyName?`, `email?`, `phoneNumber?`, `addressId?` | |
| `pickup_points` | `externalId?`, `name?`, `description?`, `addressId` | |
| `delivery_methods` | `channelId`, `externalId`, `name`, `productId?` (empty = not mapped yet) | `channelId` + `externalId` |
| `import_failures` | `channelId`, `externalId`, `reason`, `dismissedAt?`, `dismissWindow?` (empty = the channel's) | `channelId` + `externalId` |
| `tracked_orders` | `channelId`, `externalId`, `orderId?` (empty = failed import), `sourceUpdatedAt`, `until?` (empty = no end), `window?` (empty = the channel's) | `channelId` + `externalId` |
| `receipts`, `invoices` | as today, without `clientTag` | also `orderId` |
| `offers` | as today, with `channelId` instead of `src` | `channelId` + `externalId` |
| `addresses`, `products`, `items` | as today, without `clientTag` | as today |

`orders`:

- `channelId`, `externalId`
- `status` (`PENDING`, `RECORDED`, `CANCELLED`, `PARTIALLY_REFUNDED`, `REFUNDED`)
- `requiredDocumentType`, `documentTypeSetByStaff`, `paymentType`
- `buyerId` → `contacts`, `buyerExternalId?` (empty = guest)
- `total`
- `buyerNote?`, `sellerNote?`
- `placedAt`, `sourceUpdatedAt`, `recordedAt?`, `cancelledAt?`, `cancelledBy?` (`STAFF`, `CHANNEL`), `sourceCancelledAt?`, `createdAt`, `updatedAt`

The windows are stored in seconds. Staff write them as durations (`15m`, `1h`, `3d`), `0` or `-1`, checked with `windowInputSchema` of `@wae/kernel`.

Removed: `customers`, `recipients`, `deliveries`, `orders.deliveryCost`, `payments.refundedAmount`, `payments.refundedAt`, `orders.attentionReason`, `orders.sourceFingerprint`.

### Why it looks like this

- **Delivery as a position:** refunds, the total check and the receipt all work with one list of positions. Several delivery charges are several rows. A check constraint keeps the kinds right: `PRODUCT` has an offer, `DELIVERY` a delivery method.
- **Shipments separate from fulfillment:** an order can have several parcels, each with its own numbers and items. The fulfillment keeps what's common: recipient, method, pickup point.
- **`chargedQuantity` is set once, by recording,** to `quantity − removedQuantity`, and is frozen like the order's `total`. `removedQuantity` can't tell the two apart later: a refund of items that weren't handed over raises it too.
- **`removedQuantity` instead of deleting:** the channel's removal stays a fact, and its meaning follows from the shipments. Staff's restoring is a fact of its own (`restoredQuantity`), so the next pull can't undo it.
- **`onChannel` on tracking numbers:** the channel marks a number only when it disappears, so staff's unmarking isn't undone by the next pull.
- **`tracked_orders` separate from the rules:** the save rules only change rows, `trackOrders` only fetches what it's given. Staff choose per order (`window`).
- **`channelStatus` (last seen):** "newest wins" without timestamps, which Allegro doesn't give for shipping.
- **`pushNeededAt` on the fulfillment:** a failed push would be lost if it was only logged or kept in memory. A date and not a yes/no, so a change made during a push isn't taken for sent.
- **Adapters get the wanted state and have no store for orders:** the core says `SHIPPED`, and the adapter asks its channel for the rest. Notes of its own could go out of date, and pushes can be merged, so it may never see each step. Add a store only for something neither the core nor the channel can tell, and pass it in when the adapter is created.
- **`contacts` for buyer and recipient:** same shape, often different people. Each order has its own rows, never shared.
- **`total` on the order:** an order can have several payments but owes one amount.
- **`paymentType` on the order:** agreed once, and the WAPRO receipt needs exactly one value.

## Future work

- **Courier tracking.** Connect InPost, DPD, DHL, Orlen and Allegro One. WAE then sets `DELIVERED` and `PARTIALLY_DELIVERED` for shipped orders, and tracks them until they're delivered instead of for a fixed window.
- **Staff add tracking numbers**, with a carrier, and WAE sends them to the channel.
- **Refunds from channels.** Staff enter refunds by hand for now. Once a channel's refunds are connected, the adapter reports them as `refunds` rows. Then add `refunds.source`, so one refund isn't counted twice, and `refunds.paymentId` if the refunds page needs it.
- **Correction documents in WAPRO** after a refund. The WAPRO package needs a large refactor first.
- `order_events` (history of status changes), `settledAt` (when the courier transferred the money).

## Order of work

1. Schema: new tables, app-generated ids, no `clientTag`; the matching types in `@wae/contract`. Done.
2. Core: status rules, `ChannelOrder` validation, saving. Done, reworked in step 3.
3. Core for this model: schema changes (delivery positions, shipments, tracking numbers, refunds, tracked orders, channel settings), the shipping calculation, `saveChannelOrders`, `chunkRanges`, refunds and returns. Done, with the `contract`, `lib` and `kernel` packages.
4. Allegro adapter: `pullNewOrders`, `trackOrders`, `pushFulfillment`, offers by `channelId`. Done.
5. Receipts and invoices: all our writes inside the WAPRO transaction, one document per order, delivery positions. Done.
6. API and web app: text ids, delivery method mapping, failures, shipments, refunds and returns ("Refund needed", with the delivery offered), channel settings. Done.
7. Data migration. Done, see below.

## The app around the core

- **`@wae/channel`** has the channels, their windows and cursors, and the products of delivery methods. The API creates one channel per connected Allegro seller; `disabledAt` is set when the account is disconnected, and its orders stay.
- **Sync job** (`apps/api/src/sync`): all channels every 5 minutes, and when staff ask for it. Only one runs at a time; a second request waits for the same result. A channel that fails doesn't stop the others. New pulls start 10 minutes before the cursor.
- **Every request that changes orders returns the changed orders**, so the web app replaces its copies instead of guessing.
- **The web app** asks `@wae/kernel` what is possible and shows only that. It checks every answer with the contract's schemas.
- An offer without a picture has `imgSrc: null`. It never unlinks the offer's products; a new title, or another picture, does.

## Testing without Allegro and WAPRO

1. In `apps/api/.env` set `ALLEGRO_MOCKING_SERVICE_MODE=true`, `WAPRO_MOCKING_SERVICE_MODE=true`, and point `DB_FILE_PATH` and `ALLEGRO_STORE_PATH` to files that don't exist yet. The API creates them.
2. `pnpm build`, then `pnpm dev:api` and `pnpm dev:web`.
3. Connect an account with any name on *Allegro → Configuration*. The fake Allegro confirms it by itself.
4. On *Test orders*, link everything to products, then record orders and change them "on Allegro": cancel, remove items, add or remove a parcel, break an order.

The fake WAPRO has an invoice for every number that starts with `FV`, and a receipt for every number that starts with `P/`.

The fake Allegro lives in memory, so restarting the API brings its orders back as they were.

## Moving to the new database

The old database is copied into a new file and never changed, so going back means pointing `DB_FILE_PATH` at the old file.

1. Record as many pending orders as possible in the old version, then stop it.
2. Run `node dist/convert-old-db.mjs <old file> <new file>` from `apps/api` (or `/app` in the image). It needs `ALLEGRO_STORE_PATH`.
3. Set `DB_FILE_PATH` to the new file and start the new version.
4. After the first sync, map the delivery methods, and check the invoice orders the command listed.

| Old data | What happens |
|---|---|
| Products, offers, links | Copied. Picture links get the size the adapter uses, or the next sync would unlink the products |
| Recorded orders | Copied with their document. Their positions have no `externalId`, so items Allegro removes later don't show as "Refund needed", and every parcel counts as holding all of them |
| Cancelled orders | Copied, or they'd come back as pending. Their items come with the next sync |
| Pending orders | Not copied: the first sync pulls them again, from `ALLEGRO_INITIAL_CURSOR_UPDATED_AT_ISO_DATE`. Keep that date |

It refuses to run with several connected sellers: old orders don't say whose they are, and a wrong guess would bring an order in twice, with a second receipt.

## Open questions

- If several Allegro sellers are connected in production, the conversion has to ask Allegro which order belongs to whom.
- Ask the accountant: what goes on the receipt when the marketplace pays for the discount?
