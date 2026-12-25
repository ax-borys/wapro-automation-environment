# Order architecture

Status: built. An interactive view of the tables, the flow and the packages: `orders-explorer.html`.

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
   pullNewOrders: (input: { cursor: string | null }) => Promise<
      PulledOrders & { nextCursor: string }
   >;

   // The current state of the given orders: the core passes the rows of
   // tracked_orders, each saying whether the order is recorded. The adapter
   // never reads the database.
   trackOrders: (input: TrackOrdersInput) => Promise<PulledOrders>;

   // Tells the channel what staff changed. The adapter sends what its channel
   // accepts, at the pace it allows. An order in neither list wasn't sent.
   pushFulfillment: (input: { orders: FulfillmentPush[] }) => Promise<{
      // addedTrackingNumbers = staff's numbers the channel has now
      pushed: { externalId: string; status: FulfillmentPush['status']; addedTrackingNumbers: string[] }[];
      failures: { externalId: string; reason: string; retryable: boolean }[];
   }>;
};

type PulledOrders = {
   orders: ChannelOrder[];
   recordedOrders: RecordedChannelOrder[]; // passed only the lighter check, which is enough for them
   failures: ChannelOrderFailure[];
   offers: ChannelOffer[];
   leftOut: string | null; // why orders are missing, e.g. the channel had trouble; then the cursor stays
};

type FulfillmentPush = {
   externalId: string;
   status: ChannelFulfillmentStatus | 'SHIPPED' | 'CANCELLED' | null; // CANCELLED = staff cancelled it, or refunded it before anything was sent; null = leave it
   newTrackingNumbers: { number: string; carrier: string; positions: { externalId: string; quantity: number }[] }[]; // staff's, not on the channel yet
   invalidTrackingNumbers: string[]; // channel numbers staff marked
   validTrackingNumbers: string[];   // channel numbers that aren't marked
};

type TrackOrdersInput = {
   orders: {
      externalId: string;
      sourceUpdatedAt: Date;
      recorded: boolean; // check only what WAE still uses; return it in recordedOrders
   }[];
};
type ChannelOrderFailure = {
   externalId: string;
   sourceUpdatedAt: Date;
   cancelled: boolean;
   reason: string;
   recordedOrder: RecordedChannelOrder | null; // what still passes the lighter check
};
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
- `pullNewOrders` can't know which orders are recorded, so it checks everything. A failure brings what still passes the lighter check (`recordedOrder`). For a recorded order the core saves that and lists nothing: the rest is frozen.

### tracked_orders

The list of channel orders to fetch again. A row points at the channel's order, so a failed import (not an order in WAE yet) is tracked the same way as a saved order. Rows stay when tracking ends: only `until` is set. They know the channel's latest date, which `trackOrders` needs, and what staff chose.

| Order | Tracked |
|---|---|
| Staff chose (`window`): `0`, or `-1` | Never, or always. This comes before everything below |
| Its last update failed, and isn't dismissed | No end |
| Not every item is in a valid shipment | No end |
| Every item is in a valid shipment | Until the latest one + shipping window (default `3d`, until courier tracking exists), or staff's own `window` |
| The channel cancelled it | Until `cancelledAt` + cancellation window (default `1d`) |
| Staff cancelled it, refunded with nothing left to send, `RETURNED` or `DELIVERED` | Ended |
| Not in WAE, its import fails | Until it passes or is dismissed |
| The order is seen again by a pull | The rules above apply again, so it may come back |

**Windows** are in seconds: `0` = over at once, `-1` = never over. Only `windowEnd()` of `@wae/kernel` reads them. The channel has the defaults; an order (`tracked_orders.window`) and a failed import (`import_failures.dismissWindow`) can have their own, and empty means the default. Staff's choice lasts through any later change.

### pushFulfillment

- Needed when staff change the shipping status, mark tracking numbers, deliver by hand, cancel an order (`CANCELLED`) or restore one (the status before shipping again). Also when a refund, restored items or a change of a parcel's items moves the shipping status. WAE saves the change whether or not the channel accepts it.
- **The core remembers, the adapter sends.** The service that saves the change also sets `fulfillments.pushNeededAt`, in the same transaction. The adapter knows the channel's limits and what it accepts, but never what is still to be sent.
- The API pushes in the background, so staff don't wait for the channel. Every sync first pushes what is left, e.g. after a failure, a restart, or connecting the account again.
- `ordersToPush()` gives each order's current state, not a list of changes: ten changes of one order are one push. `savePushedOrders()` clears `pushNeededAt` once the channel accepted or refused it, unless staff changed the order again meanwhile.
- **Numbers staff add** (`source` = `STAFF`, `onChannel` false) go as `newTrackingNumbers` until the adapter says the channel has them. When a pull brings the number, its parcel is matched with staff's, not added twice. Staff can't add numbers yet; only the use case, the route and the Allegro request are missing.
- An order that's only partly shipped is sent as `SHIPPED`: channels have nothing between.
- `retryable: false` = the channel refused this order and would again: it's logged and not sent any more.
- A channel's pushes and pulls run one after another (`oneAtATime()`). Otherwise a pull that read the old status before a push would save it after.
- Once the channel accepts `CANCELLED`, it's last seen (`channelStatus`), like any status it accepts, and `sellerCancellation` is `COUNTED`: a pull that still shows our own cancellation doesn't cancel an order staff restored.

### Allegro

One adapter per account and its seller: `createAllegroAdapter(accountName, allegroLogin)`.

- **Ready:** the order's `status` is `READY_FOR_PROCESSING`.
- **Date for the cursor and the ranges:** Allegro's `updatedAt`. It changes only with the order's `status`, never with `fulfillment.status` or seller notes. Allegro can filter on it (`updatedAt.gte`, `updatedAt.lte`).
- **Cancelled:** by the buyer or Allegro when the order's `status` is `CANCELLED` (final on Allegro) or no items are left; by the seller when `fulfillment.status` is `CANCELLED` (can be taken back). Allegro gives no date, so `cancelledAt` is when the adapter saw it.
- **Shipping status:** `NEW` → `PENDING`, `PROCESSING` → `PREPARING`, `READY_FOR_SHIPMENT` and `READY_FOR_PICKUP` → `READY`, `SUSPENDED` → `SUSPENDED`. `SENT`, `PICKED_UP` and `RETURNED` are ignored: WAE decides those from tracking numbers and returns.
- **Shipments:** one per Allegro tracking number (`/order/checkout-forms/{id}/shipments`), holding the items Allegro lists for it. Allegro lists items without quantities, so the adapter says `null` and the core splits them. An order whose `shipmentSummary` says `NONE` isn't asked for while its `fulfillment.status` is `NEW`, `PROCESSING`, `READY_FOR_SHIPMENT` or `SUSPENDED`. With any other status it is: removing the item a parcel holds can leave `NONE`, though the parcel is still there. If an order's parcels can't be read, the order fails: without them WAE would think they were removed. If Allegro itself has trouble (no answer, or a 5xx), nothing is wrong with the order: it's left out (`leftOut`), the rest is saved, and the next sync pulls from the same cursor again.
- **Pushing:** one `PUT /order/checkout-forms/{id}/fulfillment` per order, 5 at once; Allegro has no request for several. `PENDING` → `NEW`, `PREPARING` → `PROCESSING`, `READY` → `READY_FOR_SHIPMENT`. The app needs the permission `allegro:api:orders:write`. `addTrackingNumbers()` is a placeholder until staff can add numbers. Marked tracking numbers aren't sent: Allegro can only add a number. So when staff mark the last valid one the order becomes `NEW`, and `SHIPPED` (valid again) becomes `SENT`, unless Allegro already shows `SENT`, `PICKED_UP` or `RETURNED`: the adapter asks first.
- **Limits:** 9000 requests a minute for the whole app (Client ID), all accounts together; going over blocks it for a minute. After a 429 every request waits a minute and the refused one is tried once more. A second 429 stops the push (the rest goes with the next sync) or fails the pull (nothing is wrong with the orders).
- **No answer within 30 seconds** counts as none. A push then leaves the rest for the next sync, like after a second 429.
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
      positions: { externalId: string; quantity: number | null }[]; // null = the channel gives no count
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

`Contact`, `Address` and `PickupPoint` have the fields of their tables, see "Tables".

Checked on import, but only for data WAE still uses (see "Saving"):

- `total` = every `unitPrice × quantity` + `delivery.cost`, while items are left. `orders.total` also has the items staff restored.
- buyer and recipient each have a full name or a company name
- an order without items left is cancelled
- position `externalId`s are unique within the order, and shipments only name positions of the order

The core turns `delivery.cost` into a `DELIVERY` position.

## Saving

`saveChannelOrders(tx, { channelId, ...result })` saves what a pull returned. One job runs `pullNewOrders`, then `trackOrders`, outside any transaction, then saves both results. The later copy of an order wins.

**Each order has its own transaction, and the cursor moves last** (`apps/api/src/sync/save-pulled.ts`). So:

| What goes wrong | What happens |
|---|---|
| WAE can't save one order | It goes on the failures list with the reason and is fetched again. The others are saved |
| Not even that works, e.g. a full disk, or the app dies | The cursor stays, and the next sync pulls the same orders again. Saving twice changes nothing |

### What is applied, and when

| Data | Until the order is shipped | After shipping, until recorded | After recording |
|---|---|---|---|
| Positions, prices, quantities, total | Copied | Copied; items a parcel holds stay, see below | Ignored; a position the channel removes shows "Refund needed" |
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

| Whose | In `ChannelOrder` | What became of it |
|---|---|---|
| The buyer's, or the channel's own | `cancelledAt` | `orders.buyerCancellation`, with its date in `sourceCancelledAt`; pushes never touch it |
| The seller's: ours, or made in the channel's panel | `fulfillmentStatus: 'CANCELLED'` | `orders.sellerCancellation` |

| Value | Meaning |
|---|---|
| empty | The channel shows no such cancellation |
| `OPEN` | It couldn't cancel the order, because something is handed over or the order is recorded. Staff have to decide |
| `COUNTED` | It's dealt with: the order was cancelled after it or before it. It never cancels the order again |
| `OVERRULED` | Staff restored items to go on with the order |

**A pull of a stored order,** in this order:

1. **The cancellation is over:** when the pull shows neither, both are forgotten. If the channel cancelled the order and the cancellation window isn't over (`0` = at once, `-1` = never), the order is restored now, because the parcels of a cancelled order don't follow the channel. An order that staff cancelled stays cancelled.
2. **Positions and parcels** are saved.
3. **Each cancellation the pull shows** is worked out (`followCancellations()` in `@wae/kernel`), see the table. One that is no longer shown is forgotten, also when the other one still is.
4. **Shipping status** and everything calculated.

A new order takes steps 2 to 4.

| The cancellation was | Order `PENDING`, nothing handed over | `PENDING`, something handed over | Recorded or refunded | `CANCELLED` |
|---|---|---|---|---|
| empty (new) | The order is cancelled, `cancelledBy` = `CHANNEL` | `OPEN`, a new decision | `OPEN`, a new decision | `COUNTED` |
| `OPEN` | The order is cancelled, `cancelledBy` = `CHANNEL` | stays | stays | `COUNTED` |
| `COUNTED` | stays | stays | stays | stays |
| `OVERRULED` | stays | stays | stays | `COUNTED` |

- **Whenever an order is cancelled,** by staff or the channel, its cancellations become `COUNTED`. So an order staff restored stays restored.
- **A new decision:** what staff decided about an earlier cancellation doesn't count for this one. The other one becomes `OPEN` too if it was `OVERRULED`, and `restoredQuantity` of all items goes back to 0, also of items restored before any cancellation.
- **While one is `OPEN` or `OVERRULED`,** every pull stores that nothing is left (`sourceQuantity` 0), whatever quantities the channel lists. Otherwise the quantities are the channel's.
- **What staff see while one is `OPEN`:** "Cancelled on the channel" on a pending order (`isCancelledAfterShipping()`), "Refund needed" on a recorded one. With nothing left to refund, a recorded order only says that it was cancelled (`isCancelledAndRefunded()`): that explains why items staff restored after a refund are gone again. Once they mark the shipment or clear the delivery of a pending order, the next pull cancels it. Only staff refund.
- **Staff restore items** when nothing is left of any item: the cancellations shown become `OVERRULED`, and the order goes on with the restored items, whatever is handed over. The others leave once nothing holds them. When staff undo all of it, they're `OPEN` again. If the channel still has some items, restoring says nothing about a cancellation.
- **Staff cancelled it, then the buyer too:** stays cancelled by staff, and the order card says so.
- **A push:** once the channel accepts `CANCELLED`, the seller's is `COUNTED`, so ours is never new. Once it accepts a status before shipping, the seller's is forgotten. `SHIPPED` changes nothing; the next pull does.
- **Never in WAE and without items:** not imported.

### Last seen

`fulfillments.channelStatus` is the shipping status last seen on the channel.

- The channel shows something different from last time → the channel changed it, which is newer than anything WAE saw. WAE takes it, if nothing is handed over and the order isn't cancelled.
- The channel shows the same as last time → WAE's status stays, also when staff changed it in the meantime.
- After `pushFulfillment`, `channelStatus` becomes what the channel accepted. If it didn't, the channel still shows the same as last time, so staff's change stays.
- No last seen yet (a new or migrated order) → WAE takes the channel's status.

### Positions removed by the channel

The channel lowering a quantity, or removing a position, is stored as what it has left: `sourceQuantity`. Nothing is deleted. The items are **cancelled on the channel**, and the card always says so. Whether they leave the order (`removedQuantity`) depends on what holds them:

| Order | A valid parcel holds them, or they were delivered by hand | Nothing sent holds them |
|---|---|---|
| `PENDING` | They stay. Staff mark the parcel or take them out of it, or record the order and refund | They leave by themselves: not in `total`, not on the receipt |
| Recorded | They stay, "Refund needed". The refund also records them as returned | They stay, because the document holds them, "Refund needed". The refund removes them |

- **Only a refund removes items of a recorded order,** and only ones nothing sent holds. WAE never refunds by itself: `REFUNDED` is final, while a warning goes away when the buyer takes it back.
- **A refunded item is never sent by mistake.** It was recorded as returned; if staff undo that (it never came back) and then mark its parcel, nothing holds it any more, so it leaves the order.
- `removalOf()` in `@wae/kernel` works it out, and `settleOrder()` applies it after every change. So a parcel marked by mistake gives its items back once it's valid again. Items removed before a parcel was sent stay removed.
- **Items removed before recording** aren't on the document (`quantity − chargedQuantity`), so they never come back after it.
- With no items left, shipping is `CANCELLED`. A `PENDING` order is then cancelled by staff or the next sync; a refunded one is over.

**The delivery:** when the channel removed **all** items, the form for confirming the refund also offers the delivery, ticked by default, unless it's refunded already or was free. Staff untick it to refund the items only.

- **Items and delivery:** one `refunds` row per removed position and one for the delivery with the same date, in one transaction → `REFUNDED`.
- **Items only** → `PARTIALLY_REFUNDED`, even if every item came back and shipping is `RETURNED`: the order status is about money, shipping is about items. Staff can refund the delivery later.
- When only some items were removed, the delivery isn't offered. Staff can refund it as usual.

"Refund needed" is calculated (`isRefundNeeded()` in `@wae/kernel`), not stored: `chargedQuantity − sourceQuantity − restoredQuantity − refunded items > 0`, while the order is `RECORDED` or `PARTIALLY_REFUNDED`. The refunded items are the sum of the `refunds` rows (`refundedQuantity()`). So a refund clears it, and so do staff keeping the items and the channel putting them back. Free items (`unitPrice` 0) don't count: there's nothing to refund.

**Staff restore items** (`restoreItems()`), counted in `restoredQuantity`, in any order that isn't cancelled:

- **Cancelled on the channel:** staff keep them. Before recording they go on the receipt, and `total` goes up if they were removed. After it, "Refund needed" goes away. Later pulls don't remove them again, unless the whole order is cancelled after that: then staff decide again.
- **Removed by a refund:** they're in the order again and have to be sent, even when it's `REFUNDED`. The refund stays, and they can't be refunded twice.
- **Not on the document** (removed before recording): refused once the order is recorded. They'd be sent without a receipt.
- The input is how many are kept in total, so repeating it changes nothing and `0` undoes it. If the channel puts them back, or they come back from the buyer, `restoredQuantity` goes down by itself. Refunding a kept item removes it after all.

### Tracking numbers

- A number has a source: `CHANNEL` or `STAFF`. Staff can't add numbers yet; that comes with sending them to the channel.
- **The channel** marks only its own numbers, and only when one **disappears** (it was there last time, now it isn't). If it comes back, the mark is undone, but only if the channel made it.
- **Staff** can mark and unmark any number. Marking a shipment marks all its numbers. A channel number marked or unmarked by staff is sent to the channel.
- A number marked by staff stays marked, even if the channel still has it.
- **Once items of a shipment have been returned,** neither staff nor the channel can mark its numbers: a return proves the parcel was handed over. If staff undo the return, the next pull marks a number that's gone from the channel.
- Staff can't mark or unmark numbers while the order is `CANCELLED` (restore it first).
- **A new channel number on a cancelled order** is saved already marked by the channel, so the order stays cancelled. The order card shows it; after restoring the order, staff can unmark it.
- **The channel's marks end with the cancellation:** when a pull shows neither cancellation and the order isn't cancelled in WAE after it, they're taken off the numbers still on the channel, also when staff restored the order. Marks by staff and marks on numbers that are gone stay.

### Items of a parcel

Each `shipment_positions` row has what the channel says (`channelQuantity`, empty = it gives no count) and what staff say (`staffQuantity`, empty = nothing). Only `itemsOf()` and `sentQuantity()` of `@wae/kernel` read them: staff's count first, then the channel's, then the split.

- **The split:** items without a count are divided between the valid parcels that hold them, the older first, at least one each. It's calculated, so it changes when a number is marked. 1 mug, parcel A has a wrong address, B is sent instead: both show 1, and once A is marked B still holds the mug.
- **Several parcels may hold the same items,** so the counts can add up to more than was bought.
- **The channel** may add and remove items. It never overwrites staff's count. Once both say the same, it's no longer staff's change, and the channel is followed again.
- **Staff** set how many a parcel holds in total (`setShipmentItems()`), e.g. to put a new item into a parcel the courier hasn't picked up.
- **Nobody changes** the items of an order that is `DELIVERED` or `RETURNED`, or items that came back. Staff undo the return first.
- An item cancelled on the channel stays in a parcel that's on its way, and so in the order.
- **A parcel without items** (staff took everything out) counts as none: nothing is sent by it.
- **When staff's change moves the shipping status,** the channel is told, e.g. that an order isn't sent after all.

### Failures

- **An order fails a check:** skip it, save the rest, and show it with its reason in `import_failures`. A saved order with a failure that isn't dismissed can't be recorded, because WAE's copy is outdated. Its removals, cancellation, shipping and parcels are still saved when they can be read, so staff don't ship a cancelled order.
- **A recorded order whose parcels or cancellation can't be read** is listed too, with the reason: WAE would miss changes that still count. Its order data failing is not listed, because that's frozen.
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
- **A channel that was neither synced nor connected in the last 30 minutes** (`lastSyncedAt`, `connectedAt`, `notSyncedSince()`) is shown on "Needs attention". Syncing runs every 5 minutes, so it keeps failing.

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

**WAPRO may be down:** the API starts without it and connects when it's needed. `checkWapro()` asks whether it answers before our transaction opens, because everything else waits for that one. Connecting may take 10 seconds, each request 30. Staff then see "WAPRO isn't answering", and simply try again.

**Staff record what they see.** A sync may change an order while it's on their screen. So the web app sends its copy of everything the document follows from: items with what's left, prices, linked products, document and payment type, total (`recordingCopyOf()`). WAE makes the same copy and refuses when they differ, naming each difference, e.g. "Mug: 1 item, not 2". An order that's recorded already isn't compared again, so a repeated request still succeeds.

**Every order needs its own document.** `recordInputSchema` compares which orders have one, not only how many: the same document listed twice would hide that another order has none.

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

`PENDING`, `PREPARING`, `READY`, `SUSPENDED`, `PARTIALLY_SHIPPED`, `SHIPPED`, `PARTIALLY_RETURNED`, `RETURNED`, `DELIVERED`, `CANCELLED`. Later, with courier tracking: `PARTIALLY_DELIVERED`.

Calculated by one function after every change, first matching row wins:

| Situation | Status |
|---|---|
| Nothing handed over, and the order is `CANCELLED` or all its items are removed | `CANCELLED` |
| No item was sent | `PENDING`, `PREPARING`, `READY` or `SUSPENDED`: set by staff or the channel (last seen) |
| Every item was sent and came back | `RETURNED` |
| Something returned | `PARTIALLY_RETURNED` |
| Delivered without a shipment | `DELIVERED` |
| At least one item isn't in any valid parcel | `PARTIALLY_SHIPPED` |
| Valid parcels hold every item | `SHIPPED` |

So between the first parcel and a return, only the items and the parcels that hold them decide. Nobody sets `SHIPPED` or `PARTIALLY_SHIPPED`.

- **Handed over** = held by a valid shipment that isn't empty, or every item not removed once the order is delivered without a shipment.
- **Delivered without a shipment:** staff set it for an order the buyer received without a parcel, e.g. picked up in person (`deliveredAt`). Staff can set it only while there's no valid shipment and something is left to deliver. A shipment that becomes valid later (a new channel number, or staff unmark one) doesn't clear it: staff saw the handover, so the order stays `DELIVERED`. Staff can clear it if it was a mistake, unless items came back: then they undo the return first. Later, courier tracking sets `DELIVERED` for shipped orders too.
- **A shipment is valid** while at least one of its numbers isn't marked.
- **Falling back:** when nothing is handed over any more, or a cancelled order is restored, shipping goes back to the last status before it: `PENDING`, `PREPARING`, `READY` or `SUSPENDED`, as the channel last had it (`channelStatus`, which shipping never overwrites). `PENDING` if there's none, e.g. after our own cancellation reached the channel. A status staff set that never reached the channel is lost.
- **Removed items aren't expected back:** `RETURNED` means every item that wasn't removed came back. While one was never sent, it's `PARTIALLY_RETURNED`.
- Only `PRODUCT` positions are shipped or returned; delivery isn't an item.
- Several shipments may hold the same items, e.g. a parcel sent again. See "Items of a parcel".
- **Orders with items to send stay on the pending page, recorded or not** (`getWorklist()`), so nobody forgets a parcel. Recorded ones only while they're tracked, so staff can take one off by switching its tracking off. Orders from the old database still need that, see "Moving to the new database".
- `SUSPENDED` = on hold; the order can't be recorded.
- `shippedAt` is when the first valid shipment appeared.

### Payment: where is the money?

`PENDING`, `PAID`, `CANCELLED`: money coming in only. Refunds are in `refunds`. Cash-on-delivery payments stay `PENDING` for now. Receipts don't depend on the payment status.

## Refunds and returns

Both belong to positions and are independent of each other and of shipments. Staff enter what actually happened.

- **`refunds` is the only place for money given back.** Payments only record money coming in.
- **`refunds`:** money given back. `positionId` = an item or a delivery; empty = compensation. `quantity` = how many items it's for.
  - Sending a refund again with the same id changes nothing. With other data it's a conflict that names what differs.
  - **Caps:** all refunds of one position together are at most what was charged for it (`chargedQuantity × unitPrice`). All item and delivery refunds together are at most the order's `total`. Both leave out items removed before recording. Compensation is at most what was paid, minus the item and delivery refunds already made. An item or delivery refund isn't lowered by compensation given earlier: the buyer is owed it either way. An unpaid cash-on-delivery order leaves no room for compensation.
  - An item refund is at most the price of the items it refunds (`quantity` × `unitPrice`), so its amount and its quantity can't contradict each other. An item can be refunded in parts: the next part has `quantity` 0, and at most what's left of the price of the items refunded before.
  - Compensation doesn't change the order status.
  - The order status: item and delivery refunds add up to `total` → `REFUNDED`; any refund of an item or delivery → `PARTIALLY_REFUNDED`.
- **`returnedQuantity`:** how many items of a position came back, refunded or not. Staff set the total (`setReturnedItems()`), so repeating it changes nothing and a lower number undoes it.
- **Refunding items** takes the ones that already came back first, then the ones that weren't sent, then the sent ones:
  - not sent → removed (`removedQuantity`); staff can restore them. With nothing left to send, shipping becomes `CANCELLED`, the channel is told, and tracking ends, also while the delivery isn't refunded;
  - sent → also recorded as returned. Staff can lower that number.
- Staff may record a return before the refund. The refund then keeps it.

### The three cases

1. **Shipped, but the courier hasn't picked it up:** staff mark the shipment. The items are no longer shipped, and the status is calculated again.
2. **Came back** (not collected, or wrong address):
   - recorded → refund → `RETURNED` or `PARTIALLY_RETURNED`;
   - not recorded → staff record it and refund, or mark the shipment and cancel;
   - wrong address → staff mark the shipment, and it falls back to `PENDING` to `SUSPENDED`, or `SHIPPED` or `PARTIALLY_SHIPPED` if another valid shipment exists.
3. **The buyer asks for a refund:** staff decide whether the items came back, then refund (recorded) or cancel (not recorded, nothing shipped).

## Tables

Every table except `items` has a text `id` (UUIDv7). All have `createdAt` and `updatedAt`, except `receipts` and `invoices` (only `createdAt`), and `shipment_positions`, `addresses`, `offers`, `items` and `products` (neither).

| Table | Columns besides `id` | Unique |
|---|---|---|
| `channels` | `type`, `externalId` (the account), `name`, `syncCursor?`, `lastSyncedAt?`, `connectedAt`, `disabledAt?`, `cancellationWindow` (`1d`), `retryWindow` (`3d`), `shippingWindow` (`3d`) | `type` + `externalId` |
| `orders` | see below | `channelId` + `externalId` |
| `positions` | `orderId`, `kind` (`PRODUCT`, `DELIVERY`), `offerId?`, `deliveryMethodId?`, `externalId?`, `title`, `imgSrc?`, `quantity`, `unitPrice`, `removedQuantity`, `restoredQuantity`, `sourceQuantity?`, `chargedQuantity?`, `returnedQuantity` | `orderId` + `externalId` |
| `payments` | `orderId`, `externalId?`, `status`, `amount`, `paidAt?`, `cancelledAt?` | `orderId` + `externalId` |
| `fulfillments` | `orderId`, `status`, `channelStatus?`, `pushNeededAt?`, `recipientId`, `deliveryMethodId`, `pickupPointId?`, `packages`, `shippedAt?`, `deliveredAt?`, `returnedAt?`, `cancelledAt?` | `orderId` |
| `shipments` | `orderId`, `externalId?` | `orderId` + `externalId` |
| `shipment_positions` | `shipmentId`, `positionId`, `channelQuantity?` (empty = no count), `staffQuantity?` (empty = staff changed nothing) | `shipmentId` + `positionId` |
| `tracking_numbers` | `shipmentId`, `number`, `carrier`, `source` (`CHANNEL`, `STAFF`), `onChannel`, `markedAt?`, `markedBy?` (`CHANNEL`, `STAFF`) | `shipmentId` + `number` |
| `refunds` | `orderId`, `positionId?` (empty = compensation), `quantity?` (empty = not items, 0 = another part of refunded ones), `amount` | |
| `contacts` | `firstName?`, `lastName?`, `companyName?`, `email?`, `phoneNumber?`, `addressId?` | |
| `pickup_points` | `externalId?`, `name?`, `description?`, `addressId` | |
| `delivery_methods` | `channelId`, `externalId`, `name`, `productId?` (empty = not mapped yet) | `channelId` + `externalId` |
| `import_failures` | `channelId`, `externalId`, `reason`, `dismissedAt?`, `dismissWindow?` (empty = the channel's) | `channelId` + `externalId` |
| `tracked_orders` | `channelId`, `externalId`, `orderId?` (empty = failed import), `sourceUpdatedAt`, `until?` (empty = no end), `window?` (empty = the channel's) | `channelId` + `externalId` |
| `receipts` | `orderId`, `number`, `fiscalNumber` | `orderId`; `number`; `fiscalNumber` |
| `invoices` | `orderId`, `number` | `orderId`; `number` |
| `offers` | `channelId`, `externalId`, `title`, `imgSrc?`, `approved` | `channelId` + `externalId` |
| `items` | `offerId`, `productId`, `quantity` (pieces in one unit of the offer) | `offerId` + `productId` |
| `products` | `src` (the ERP), `externalId`, `name`, `imgSrc?`, `tax` (0, 8, 23), `stock`, `syncedAt?` (empty = not compared with the ERP yet) | `src` + `externalId` |
| `addresses` | `street`, `postalCode`, `city`, `countryCode` | |

`orders`:

- `channelId`, `externalId`
- `status` (`PENDING`, `RECORDED`, `CANCELLED`, `PARTIALLY_REFUNDED`, `REFUNDED`)
- `requiredDocumentType`, `documentTypeSetByStaff`, `paymentType`
- `buyerId` → `contacts`, `buyerExternalId?` (empty = guest)
- `total`
- `buyerNote?`, `sellerNote?`
- `placedAt`, `sourceUpdatedAt`, `recordedAt?`, `cancelledAt?`, `cancelledBy?` (`STAFF`, `CHANNEL`), `buyerCancellation?`, `sellerCancellation?` (`OPEN`, `COUNTED`, `OVERRULED`), `sourceCancelledAt?` (empty exactly when `buyerCancellation` is), `createdAt`, `updatedAt`

The windows are stored in seconds. Staff write them as durations (`15m`, `1h`, `3d`), `0` or `-1`, checked with `windowInputSchema` of `@wae/kernel`.

Removed: `customers`, `recipients`, `deliveries`, `orders.deliveryCost`, `payments.refundedAmount`, `payments.refundedAt`, `orders.attentionReason`, `orders.sourceFingerprint`.

### Why it looks like this

- **Delivery as a position:** refunds, the total check and the receipt all work with one list of positions. Several delivery charges are several rows. A check constraint keeps the kinds right: `PRODUCT` has an offer, `DELIVERY` a delivery method.
- **Shipments separate from fulfillment:** an order can have several parcels, each with its own numbers and items. The fulfillment keeps what's common: recipient, method, pickup point.
- **`chargedQuantity` is set once, by recording,** to `quantity − removedQuantity`, and is frozen like the order's `total`. `removedQuantity` can't tell the two apart later: a refund of items that weren't handed over raises it too.
- **`sourceQuantity` and `removedQuantity`:** the first is what the channel says, the second what that means here, which follows from the parcels, the document and the refunds. Staff's restoring is a fact of its own (`restoredQuantity`), so the next pull can't undo it.
- **`onChannel` on tracking numbers:** the channel marks a number only when it disappears, so staff's unmarking isn't undone by the next pull. For staff's own numbers it says whether the channel has them.
- **Two counts on `shipment_positions`:** with one, nobody could tell staff's change from an old count of the channel, and the next pull would undo it.
- **`tracked_orders` separate from the rules:** the save rules only change rows, `trackOrders` only fetches what it's given. Staff choose per order (`window`).
- **`buyerCancellation` and `sellerCancellation`:** item counts can't tell whose cancellation staff dealt with, so one by the other party would be missed. It's stored for each, also when it couldn't cancel the order.
- **`channelStatus` (last seen):** "newest wins" without timestamps, which Allegro doesn't give for shipping.
- **`pushNeededAt` on the fulfillment:** a failed push would be lost if it was only logged or kept in memory. A date and not a yes/no, so a change made during a push isn't taken for sent.
- **Adapters get the wanted state and have no store for orders:** the core says `SHIPPED`, and the adapter asks its channel for the rest. Notes of its own could go out of date, and pushes can be merged, so it may never see each step. Add a store only for something neither the core nor the channel can tell, and pass it in when the adapter is created.
- **`contacts` for buyer and recipient:** same shape, often different people. Each order has its own rows, never shared.
- **`total` on the order:** an order can have several payments but owes one amount.
- **`paymentType` on the order:** agreed once, and the WAPRO receipt needs exactly one value.

## Future work

The home page has its own list: `home-page.md`.

- **Courier tracking.** Connect InPost, DPD, DHL, Orlen and Allegro One. WAE then sets `DELIVERED` and `PARTIALLY_DELIVERED` for shipped orders, and tracks them until they're delivered instead of for a fixed window.
- **Staff add tracking numbers**, with a carrier, and WAE sends them to the channel. The contract, saving and `ordersToPush()` are ready. Left: a service that adds a shipment with source `STAFF`, its route and form, and the request in the Allegro adapter's `addTrackingNumbers()`.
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

- **`@wae/channel`** has the channels, their windows and cursors, and the products of delivery methods. The API creates one channel per connected Allegro seller, as soon as a check finds its code approved, and makes sure of that with every sync; `disabledAt` is set when the seller's last account is disconnected, and its orders stay.
  - **Reconnecting never changes an account's seller:** tokens of another one are thrown away (`OTHER_SELLER`). Otherwise the old seller's shop would stay on with nobody syncing it.
  - **A sync works for one seller:** before each step that needs a token, the account must still be that seller's. If it was disconnected and connected again as another one's, the sync stops with an error, and the cursor and staff's unsent changes stay.
  - **Only a check sends codes to Allegro** (`finishAuthorization()`): the page's, while it's open, and the one every sync starts with, for all accounts. So an approved account is connected within about 5 minutes with the page closed too. Allegro gives tokens for a code only once, so a code is sent by one request at a time, and whoever checks it meanwhile waits for the same answer. A step of a sync that needs a token only uses or renews the stored ones.
  - **A shop is synced as soon as a check finds that its own seller approved the code:** by the sync that made the check, or after the page's check in the background, once a sync of it that is already running ends. It's late 30 minutes after its last sync or its last connection (`connectedAt`), whichever is later, so "Not syncing" means that syncing keeps failing.
  - **Only disconnecting disables a channel, never a sync:** if the file with the accounts were lost, a sync would switch off every shop without a word. Now they show as "Not syncing".
- **Sync job** (`apps/api/src/sync`): all channels every 5 minutes, and when staff ask for it. Only one runs at a time; a second request waits for the same result. A channel that fails doesn't stop the others, and an order that can't be saved doesn't stop its channel. When a channel left orders out, the rest is saved, the sync reports it, and the cursor stays. New pulls start 10 minutes before the cursor.
- **Every request that changes orders returns the changed orders**, so the web app replaces its copies instead of guessing.
- **The web app** asks `@wae/kernel` what is possible and shows only that. It checks every answer with the contract's schemas.
- An offer without a picture has `imgSrc: null`. It never unlinks the offer's products; a new title, or another picture, does.

## The web app's stores

What several pages show is in one store that all of them load into and read from, so two pages can't say different things: the orders, the work list (ids of the worklist and the refunds, and the failures), the channels, and the offers with their products. No page keeps a copy or a list of ids.

**Which data wins:**

- **Of two loads, the one asked for later,** whichever answer arrives first (`lib/latest.ts`). Going by arrival, a slow old answer would undo a newer one. For the channels and the offers that also decides which ones are in the list (`createLatestList()`): otherwise a new channel would be missing until the next load.
- **A load that fails doesn't count:** an older answer that arrives after it is shown.
- **An offer that came with an order while the offers were loading stays,** also when their answer doesn't have it: it may have been read before.
- **A change made here wins over every load asked for before it,** for the order's data and for its place on the lists. So changes are sent at once and never wait for a load.
- **Only real changes count as made here.** An order that was only loaded doesn't: otherwise one a colleague finished would stay on the worklist when two pages load at once.
- **An order's copies of its offers and delivery method** follow the same rule, in every order that has them.

**Loading the work list** (`GET /order/worklist` and `GET /order/attention`):

| Load | While another one is running |
|---|---|
| `loadWorkList()`: a page opens | Shares it: the page only needs the current list |
| `reloadWorkList()`: after a sync, a refused recording or a changed dismiss window | Waits until it's over, then asks again: the running one may have been read before that happened. Several that wait share the next load |

- It waits for the running load, not for the sync. A sync asks the channel and can take a minute, and staff would wait for it with every click.
- A refused recording loads the whole list, not only the refused orders: what staff see is out of date anyway, and it needs no endpoint of its own.

**Cards don't move under staff's hands.** A change here only puts an order on the lists it now belongs to; only a load takes one off. So a recorded order stays on the pending page, and a refunded one on the attention page, until the next load.

**The work list and the channels keep when they were loaded** (`loadedAt`). The home page needs it to say how old its numbers are when it can't update, see "Loading" in `home-page.md`.

**The worklist's rule exists twice:** `getWorklist()` in SQL, and `isOnWorklist()` in the kernel, because the web app has to place a changed order without asking. The tests of `getWorklist()` compare the two.

## Testing without Allegro and WAPRO

1. In `apps/api/.env` set `ALLEGRO_MOCKING_SERVICE_MODE=true`, `WAPRO_MOCKING_SERVICE_MODE=true`, and point `DB_FILE_PATH` and `ALLEGRO_STORE_PATH` to files that don't exist yet. The API creates them.
2. `pnpm build`, then `pnpm dev:api` and `pnpm dev:web`.
3. Connect an account with any name on *Allegro → Configuration*. The fake Allegro confirms it by itself.
4. On *Test orders*, link everything to products, then record orders and change them "on Allegro": cancel, remove items, add a parcel (also with only the first item) or remove one, break an order.

The fake WAPRO has an invoice for every number that starts with `FV`, and a receipt for every number that starts with `P/`.

The fake Allegro lives in memory, so restarting the API brings its orders back as they were.

## Moving to the new database

The old database is copied into a new file and never changed, so going back means pointing `DB_FILE_PATH` at the old file. That's safe only until something is recorded in the new version: the old one would show those orders as pending, and they could get a second receipt.

1. Record as many pending orders as possible in the old version, then stop it.
2. Run `node dist/convert-old-db.mjs <old file> <new file>` from `apps/api` (or `/app` in the image). It needs `ALLEGRO_STORE_PATH`.
3. Set `DB_FILE_PATH` to the new file and start the new version.
4. After the first sync, map the delivery methods, and check the invoice orders the command listed.

| Old data | What happens |
|---|---|
| Products, offers, links | Copied. Picture links get the size the adapter uses, or the next sync would unlink the products |
| Recorded orders | Copied with their document. Their positions have no `externalId`, so items Allegro removes later don't show as "Refund needed", and every parcel counts as holding some of them. Copied without tracking, but the first sync starts it, see below |
| Cancelled orders | Copied, or they'd come back as pending. Their items come with the next sync |
| Pending orders | Not copied: the first sync pulls them again, from `ALLEGRO_INITIAL_CURSOR_UPDATED_AT_ISO_DATE`. Keep that date |

It refuses to run with several connected sellers: old orders don't say whose they are, and a wrong guess would bring an order in twice, with a second receipt.

**To fix before moving:** old recorded orders ask for work again, see `docs/issues/0001-old-recorded-orders-come-back.md`.

## Open questions

- If several Allegro sellers are connected in production, the conversion has to ask Allegro which order belongs to whom.
- Ask the accountant: what goes on the receipt when the marketplace pays for the discount?
