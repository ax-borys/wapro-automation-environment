# @wae/kernel

Shared business rules for services, sales channel adapters and the dashboard. Functions calculate results from supplied facts. The caller loads and saves the data.

## Core concepts

A `FullOrder` from [@wae/contract](../contract/README.md) supplies most facts below. Smaller types let a service load only what a calculation needs. Order status describes recording and refunds. Fulfillment status describes shipping. Payment status describes incoming money.

A product position keeps its original or increased quantity. Subtract removals for what remains. Recording freezes the charged count. Source quantity, staff restorations, refunds and returns describe different events. A parcel or handover can keep an item in the order after the channel removes it.

## How it works

The adapter parses channel data. The order service applies cancellation decisions, then computes refund status, removals, total, shipping and tracking. The web app uses the same rules to show actions and tasks. A blocker explains why an action cannot start. A repeat can already be complete, so check `isMoveDone` separately.

Buyer and seller cancellations have independent states. A newly shown cancellation is OPEN until it takes effect or staff keep items. COUNTED prevents a repeat from cancelling a restored order. OVERRULED remembers a decision to continue. A new cancellation from the other party can require a fresh decision. Disappearance clears only that party's state.

See [order architecture](../../docs/architecture/orders.md) for recording, shipping and refunds, and [home page decisions](../../docs/architecture/home-page.md) for shop time and stock. When interpreting tasks for converted orders, check the [legacy tracking issue](../../docs/issues/0001-old-recorded-orders-come-back.md).

## Requirements

Use parsed contract values, real dates, whole item counts and money in grosze. Supply the same `now` for calculations on one snapshot. The kernel uses Valibot, `@wae/contract` and `@wae/lib`. It cannot import domain packages, `@wae/db`, `@wae/allegro` or `@wae/wapro`, including subpaths.

## API

All exports are at `@wae/kernel`. Rules are synchronous. Predicates return booleans. Problem functions return an explanation or null. Business refusals are values. Parsing can throw Valibot errors and date calculations need valid dates.

### Incoming orders and cancellations

| Export | Result |
| --- | --- |
| `describeIssues(issues): string` | Joins Valibot issue messages, prefixing each with its dotted path when present. |
| `parseChannelOrders(input: unknown[], recorded?: ReadonlySet<string>): ParsedOrders` | Validates each mapped order, using the light schema for external ids in the set. Returns `orders`, `recordedOrders` and `failures`. Full failures carry the light copy when possible. Throws if the initial check of string id, source date or supplied cancellation date fails. |
| `canChannelRestore(order, channel, now?)` | Only a CHANNEL cancellation with a date still inside `cancellationWindow`. |
| `followCancellations(order, { byBuyer, bySeller })` | Takes status, handover facts and both states. Returns `buyerCancellation`, `sellerCancellation`, `cancelsOrder`, `needsDecision`. An open cancellation cancels an unsent pending order and counts both shown states. A cancelled order counts every shown state. Otherwise a new open state reopens any overruled one and asks the caller to reset restorations. |
| `isNothingLeft({ buyerCancellation, sellerCancellation })` | Either is OPEN or OVERRULED. Treat source counts as zero. |
| `cancellationsAfterRestoring(order)` | Returns both states. If all product source counts are zero, any restoration makes present states OVERRULED. Undoing all reopens overruled states. Otherwise leaves them alone. |
| `isCancelledAfterShipping(order)` | Pending, handed over and at least one OPEN cancellation. |
| `isCancelledAndRefunded(order)` | Recorded, at least one OPEN cancellation, no refund needed and items staff can still restore. The order card then says who cancelled it. |

### Recording and order status

| Export | Result |
| --- | --- |
| `OrderStatus`, `OrderState` | Order status union and facts for moves. State includes status, nullable fulfillment with status and delivery time, shipments and nullable failure with dismissal time. |
| `ORDER_MOVES`, `OrderMove` | Map of `{ from, to }` and its keys. `record` moves pending to recorded, `cancel` pending to cancelled, `restore` cancelled to pending. |
| `isRecorded(status)`, `isMoveDone(status, move)` | Recorded includes both refund statuses. Done means target reached, including refunded orders for recording. |
| `MoveBlocker`, `moveBlocker(order, move)`, `canMoveOrder(order, move)` | Blocker union is `status`, `outdated`, `empty`, `on-hold`, `handed-over`. Returns the first applicable blocker or null. The predicate tests for null. Handing over blocks cancellation. |
| `recordBlocker(order)` | For a pending order, returns `outdated` for an open failure, `empty` for cancelled shipping, `on-hold` for suspended shipping, else null. Check links separately. |
| `recordingCopyOf(order): RecordingCopy` | Captures order id, document and payment types, total and lines with remaining counts, prices and product links sorted by product id. |
| `recordingDifferences(seen, now): string[]` | Compares copies of the same order by position id. Lists document, payment, quantity, price, link and total changes. Empty means no differences found. |
| `productsOfPosition(position)` | `{ product, quantity }[]` per unit from offer links or a mapped delivery with quantity one. Empty without links. |
| `chargedQuantityOf(position): number` | Frozen charge count or current remaining count. |
| `isOnReceipt(position)`, `isMissingProduct(position)` | Positive charged count and either product or paid delivery. Missing means such a position has no products. |
| `orderTotalOf(positions): number` | Sums remaining counts times unit prices including delivery. Keep the saved total once recorded. |
| `contactNameOf(contact): string \| null` | First and last name together, else company or null. |

### Parcels and shipping

| Export | Shape or result |
| --- | --- |
| `ShipmentFacts` | `{ id, items, trackingNumbers }`. Items have position id and nullable channel and staff counts. Numbers have nullable `markedAt`. |
| `ParcelFacts`, `SendingFacts` | Positions with id, kind, quantity and removed quantity plus shipments. Sending adds nullable fulfillment with `deliveredAt`. |
| `HandoverFacts`, `ShippingFacts` | Handover needs nullable fulfillment with delivery time and shipments with items and numbers. Shipping needs order status, positions including returns, shipments and a **present** fulfillment with status, channel status and delivery time. |
| `leftQuantity(position): number`, `hasItemsLeft(order)` | Quantity minus removed count. The predicate looks for any remaining product. |
| `isValidShipment(shipment)`, `isHeld(item)`, `isSending(shipment)` | Valid means an unmarked number. Held means the staff count, falling back to channel count, is nonzero or unknown. Sending needs both validity and a held item. |
| `hasReturnedItems(order, shipment)` | A held position has a positive return count. |
| `itemsOf(facts, shipment)` | Returns `{ position, quantity }[]` without zeros. Staff counts win. Split unknown counts across valid parcels in id order after known counts, at least one each when pieces remain. An unresolved count on an invalid parcel can be null. |
| `sentQuantity(facts, position): number`, `isEverythingSent(facts)` | Counts hand delivery as all remaining pieces. Caps parcel sums at that count because parcels can overlap. The predicate checks all product positions. |
| `isHandedOver(facts)` | A delivery time or a valid nonempty shipment. |
| `UNSENT_STATUSES`, `isBeforeShipping(status)` | Unsent includes the four channel statuses plus PARTIALLY_SHIPPED. The type guard accepts only the four. |
| `shippingStatusOf(facts: ShippingFacts)` | Without handover, cancelled or empty gives CANCELLED. Otherwise keep a pre-shipping status or fall back to the channel's or PENDING. After handover test in order for all sent and returned, any returned, delivered by hand, all sent, then partly shipped. |
| `canChangeShipping(order)` | Needs fulfillment, remaining items, no cancellation and no handover. |
| `deliveryProblem(order)` | Requires shipping and items, no valid parcel or cancellation to deliver. Undo returns before clearing delivery. |
| `parcelProblem(order)`, `markingProblem(order, shipment)` | Cancelled orders block both. Delivered or returned shipping blocks editing contents. Returned items block marking numbers. |
| `maxReturnedQuantity(facts, position): number` | Larger of already returned and sent counts for products, zero for delivery. |

### Money, removals and returns

| Export | Shape or result |
| --- | --- |
| `RefundFacts`, `RefundedFacts`, `NewRefund` | Full facts need status, total, positions with id, charged count and price, payments with status and amount, and refunds with position id, amount and quantity. Reduced facts use status and refunds. New refund has nullable `positionId` and `amount`. |
| `canRefund(order)` | RECORDED or PARTIALLY_REFUNDED. |
| `refundLeftFor(facts, position): number` | Remaining charged amount capped by remaining order total. Compensation does not reduce this. |
| `refundedItemsLeft(facts, position): number` | Unpaid part of the price of pieces already refunded. A later installment can have quantity zero. |
| `compensationLeft(facts): number` | Paid money less all refunds and compensation, at least zero. |
| `refundProblem(facts, refund)` | Checks status, position membership and money caps. Caller checks item quantity and its price cap separately. |
| `refundedQuantity(order, position)`, `refundableQuantity(order, position)` | Refunded product count and remaining charged count. Fully refunded counts all charged products, even free ones. Delivery has zero refunded pieces. |
| `refundNeededQuantity(order, position): number` | Charged or remaining count minus source, restored and refunded pieces, at least zero. Unknown source gives zero. |
| `isRefundNeeded(order)` | A refundable order has a positive-price position with a positive needed count. |
| `refundStatusOf(facts): OrderStatus` | For recorded statuses, position refunds of zero, less than total or at least total give RECORDED, PARTIALLY_REFUNDED or REFUNDED respectively. Compensation leaves status alone. |
| `removalOf(facts, position)` | Returns `{ removedQuantity, restoredQuantity }` from sending and refund facts. Preserve pre-recording removals. Parcels, handover, returns and unrefunded charges hold items. Trim restorations when no longer needed. |
| `restorableQuantity(order, position): number` | Maximum total staff may keep. Excludes items removed before recording. Zero for delivery or a cancelled order. |
| `refundedItemsOf(facts, position, quantity)` | Returns removed, restored and returned counts for an additional refund. Accounts for pieces already gone, removes unsent ones and records sent ones as returned. |

### Windows, tracking and work

| Export | Result |
| --- | --- |
| `NO_END`, `windowInputSchema`, `formatWindow(seconds)` | Minus one means never. Valibot trims and converts duration strings, `0` or `-1` to seconds. Format as a duration or a sentinel string. |
| `windowEnd(start, window): Date \| null`, `isOver(end, now?)` | Add seconds. Null never ends. Reaching the end counts as over. |
| `TrackingFacts`, `TrackingWindows` | Order status, cancellation actor and time, shipping status and times, positions, dated shipments, failure dismissal and tracking override. Windows carry `cancellationWindow` and `shippingWindow`. |
| `Tracking`, `trackingOf(facts, windows)` | Returns `{ tracked: false }` or `{ tracked: true, until: Date \| null }`. Staff 0 or -1 wins. Open failures keep tracking. Channel cancellations use the cancellation window. Staff cancellation, returned, delivered and recorded with cancelled shipping stop. Otherwise track through the last sending parcel plus the override or shipping window, indefinitely until all sent. |
| `isTracked(row, now?)`, `isCopyFinal(order)` | Tracking needs a row whose `until` has not passed or been reached. Final means recorded or a dismissed update failure. |
| `dismissalOf(failure, channel): Date \| null` | Creation time plus the failure override or channel retry window for an unsaved order. |
| `notSyncedSince(channel, now?): Date \| null` | Enabled and both connection and last sync older than 30 minutes. Returns the last sync or, if absent, connection time. Otherwise null. |
| `isOnWorklist(order, finishedSince, now?)` | Pending, recently recorded or cancelled, or recorded with unsent status and active tracking. Mirrors the order package's query. |
| `tasksOf(order: FullOrder, now): Task[]` | Independent unlinked, document, refund and send tasks. Suspended or cancelled shipping suppresses recording and sending work. Sending needs tracking and excludes sent or refund-needed pieces. Refunds wait from source cancellation or update, other tasks from placement. |
| `taskOfFailure(failure): Task` | Takes id, reason, creation time and nullable order id of an open failure. Produces a separate failure task. |

### Shop time, sales and stock

| Export | Shape or result |
| --- | --- |
| `Range`, `Period`, `periodsAt(at)` | `{ from: Date, to: Date }` includes only the start boundary. Returns `{ current, before }` per `today`, `week`, `month`. Compares today to the same weekday last week, seven days including today to the prior seven, and month to the same elapsed part of last month capped at its end. |
| `shopDayOf(date)`, `shopHourOf(date)` | Warsaw calendar day as `YYYY-MM-DD` and hour 0–23. |
| `shopDayStart(at, daysAgo = 0)`, `shopDaysBetween(first, last)` | Polish midnight as a Date and inclusive calendar day strings. Calendar arithmetic accommodates clock changes. |
| `isSale(order)` | Any status except CANCELLED. |
| `LinkedStock`, `availableStock(items)` | Each link has `stock`, `reserved`, `quantity`. Returns the smallest whole offer count after reservations, floored at zero, or null without links. |
| `daysOfStock(stock, unitsSold, days)` | Whole days at that pace or null for unknown stock or zero sales. |
| `isLowStock({ stock, daysLeft })`, `isStockOld(stockSyncedAt, now)` | Sold out or known stock with fewer than five days left. Stock age is old when missing or over one hour. |

### Offers and products

| Export | Shape or result |
| --- | --- |
| `compareOffer(a, b, transform?)` | Shallow title and image equality. Optional transform receives key, value and object. |
| `mapOffersById(offers)` | Map keyed by local id, last entry wins. |
| `SrcExternalId`, `keySrcExternalId`, `mapBySrcExternalId(values)` | Objects have string `src` and `externalId`. Returns a map with last value per pair and a key function `(src, externalId) => string`. Use it for lookups. |
| `DifferableProduct`, `ProductDifference`, `DiffProductsResult` | First two are partial product inserts. Result has `difference` and boolean `isDifferent`. |
| `diffProducts(input, stored): DiffProductsResult` | Compares only supplied keys by strict equality and returns changed values. |

## How to use

The dashboard builds the copy from what staff saw. The API can compare it against a fresh order. Missing links matter when WAE creates the receipt.

```ts
import type { FullOrder } from '@wae/contract';
import { canMoveOrder, isMissingProduct, recordingCopyOf, tasksOf } from '@wae/kernel';

function review(order: FullOrder, now: Date) {
   return {
      tasks: tasksOf(order, now),
      canCreateReceipt: order.requiredDocumentType === 'RECEIPT'
         && canMoveOrder(order, 'record') && !order.positions.some(isMissingProduct),
      copy: recordingCopyOf(order),
   };
}
```

Run the package tests from the workspace root with `pnpm vitest run --project @wae/kernel`.
