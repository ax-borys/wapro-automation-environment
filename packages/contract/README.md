# @wae/contract

Shared Valibot schemas and TypeScript types for WAE data, sales channel adapters and dashboard responses. Services decide which changes are allowed.

## Core concepts

A row is the stored entity. An insert input can omit defaulted or nullable columns. A full entity includes the relations a caller loaded. Channel data uses external ids and has its own schemas because it arrives before local ids, links and history exist.

Money is in whole grosze. Use real `Date` values. The [web parser](../../apps/web/src/lib/parse-answer.ts) revives ISO timestamps under keys ending in `At` or named `until` before checking response data.

## How it works

The package derives entity schemas from Drizzle table definitions, with additional checks on selected fields. Parse outside input with `v.parse` to get typed data or a `ValiError`. Use `v.safeParse` to inspect issues without throwing. Types alone perform no checks. Row schemas do not enforce all database constraints or service rules.

Use the full channel check for imports. Once an order is recorded, shipping and removals can still change while its financial data stays fixed. The lighter check lets those changes through even if a field such as the total fails the full check. See [order sync](../../docs/architecture/orders.md).

## Requirements

This package uses `@wae/db/schemas`, Drizzle's Valibot integration and uniqueness helpers from `@wae/lib`. No database client or transaction is needed. Use these contracts across domains, integrations and the web app. Domain packages and sales channel adapters cannot import each other.

## API

### Values and status lists

| Export | Meaning |
| --- | --- |
| `idSchema`, `countSchema`, `moneySchema` | UUID string, integer at least one, nonnegative integer respectively. The app creates UUIDv7 ids. |
| `CHANNEL_TYPES`, `DOCUMENT_TYPES`, `POSITION_KINDS` | ALLEGRO or SHOP, RECEIPT or INVOICE, PRODUCT or DELIVERY. |
| `ORDER_STATUSES`, `RECORDED_STATUSES` | PENDING, CANCELLED and the recorded subset RECORDED, PARTIALLY_REFUNDED, REFUNDED. |
| `PAYMENT_TYPES`, `PAYMENT_STATUSES` | PREPAID or POSTPAID. Incoming money can be PENDING, PAID or CANCELLED. |
| `CANCELLED_BY`, `TRACKING_SOURCES` | STAFF and CHANNEL. The first records who cancelled in WAE, the second who added or marked a number. |
| `CANCELLATION_STATES` | OPEN needs a decision, COUNTED has taken effect, OVERRULED means staff kept items. Null on the order means absent. |
| `CHANNEL_FULFILLMENT_STATUSES`, `ChannelFulfillmentStatus` | Readonly list and element type for PENDING, PREPARING, READY, SUSPENDED. |
| `LAST_SEEN_STATUSES`, `FULFILLMENT_STATUSES` | Last seen adds CANCELLED to the channel list. Local shipping also includes PARTIALLY_SHIPPED, SHIPPED, PARTIALLY_RETURNED, RETURNED and DELIVERED. |

### Rows and inserts

Each pair lists the select schema and row type, then the insert schema and input type. Supply a local `id` on inserts except for the composite item key. See [table keys and constraints](../db/README.md).

| Select | Insert | Main fields |
| --- | --- | --- |
| `addressSchema`, `Address` | `addressInputSchema`, `AddressInput` | Street, postal code, city and country code. |
| `contactSchema`, `Contact` | `contactInputSchema`, `ContactInput` | Nullable first, last and company names, email, phone number and address id. |
| `channelSchema`, `Channel` | `channelInputSchema`, `ChannelInput` | Type, external id, name, cursor, sync, connection and disable times, cancellation, retry and shipping windows. |
| `deliveryMethodSchema`, `DeliveryMethod` | `deliveryMethodInputSchema`, `DeliveryMethodInput` | Channel, external id, name, nullable product id. |
| `pickupPointSchema`, `PickupPoint` | `pickupPointInputSchema`, `PickupPointInput` | External id, name, description and required address id. |
| `offerSchema`, `Offer` | `offerInputSchema`, `OfferInput` | Channel, external id, title, nullable `imgSrc`, approval flag. |
| `productSchema`, `Product` | `productInputSchema`, `ProductInput` | `src`, external id, name, image, stock, sync time, numeric tax 0, 8 or 23. |
| `itemSchema`, `Item` | `itemInputSchema`, `ItemInput` | Offer id, product id and positive quantity per offer unit. |
| `orderSchema`, `Order` | `orderInputSchema`, `OrderInput` | Channel and external id, buyer, status, document type and staff choice flag, payment type, total, notes, placement, source and recording times. Local `cancelledAt` and `cancelledBy`, `sourceCancelledAt`, `buyerCancellation`, `sellerCancellation`. |
| `positionSchema`, `Position` | `positionInputSchema`, `PositionInput` | Order, kind, offer or delivery method, external line id, title, image, unit price, quantity and counts removed, restored, charged, returned and left at source. |
| `paymentSchema`, `Payment` | `paymentInputSchema`, `PaymentInput` | Order, nullable external id, status, amount, paid and cancelled times. |
| `refundSchema`, `Refund` | `refundInputSchema`, `RefundInput` | Order, positive amount, nullable position id for compensation, nullable item quantity. |
| `receiptSchema`, `Receipt` | `receiptInputSchema`, `ReceiptInput` | Order id, WAPRO number and fiscal number. |
| `invoiceSchema`, `Invoice` | `invoiceInputSchema`, `InvoiceInput` | Order id and invoice number. |
| `fulfillmentSchema`, `Fulfillment` | `fulfillmentInputSchema`, `FulfillmentInput` | Order, recipient, delivery method, optional pickup, packages, status, channel status, push and shipping times. |
| `shipmentSchema`, `Shipment` | `shipmentInputSchema`, `ShipmentInput` | Order and nullable external shipment id. |
| `shipmentPositionSchema` | `shipmentPositionInputSchema` | Shipment and position ids, nullable `channelQuantity` and `staffQuantity`. Infer types from the schemas. |
| `trackingNumberSchema`, `TrackingNumber` | `trackingNumberInputSchema`, `TrackingNumberInput` | Shipment, nonempty number on insert, carrier, source, `onChannel`, `markedAt`, `markedBy`. |
| `trackedOrderSchema`, `TrackedOrder` | `trackedOrderInputSchema`, `TrackedOrderInput` | Channel and external id, optional order link, source time, `until` and `window`. |
| `importFailureSchema`, `ImportFailure` | `importFailureInputSchema`, `ImportFailureInput` | Channel and external id, reason, `dismissedAt`, `dismissWindow`. |

### Loaded relations and recording

| Schema and type | Shape |
| --- | --- |
| `contactWithAddressSchema`, `ContactWithAddress` | Contact plus nullable `address`. |
| `pickupPointWithAddressSchema`, `PickupPointWithAddress` | Pickup point plus required `address`. |
| `fullFulfillmentSchema`, `FullFulfillment` | Fulfillment with recipient and address, delivery method and nullable pickup point with address. |
| `fullPositionSchema`, `FullPosition` | Position plus nullable `offer` with item links and nested products, and nullable `deliveryMethod` with nullable product. |
| `fullShipmentSchema`, `FullShipment` | Shipment plus `trackingNumbers` and shipment-position `items`. |
| `fullOrderSchema`, `FullOrder` | Order plus `channel` (id, type, name), buyer with address, full positions, payments, full shipments and refunds. Nullable full fulfillment, receipt, invoice, import failure and tracked order. |
| `recordingCopySchema`, `RecordingCopy` | `{ orderId, documentType, paymentType, total, positions }`. Each position has `positionId`, `title`, `quantity`, `unitPrice`, `products: { productId, quantity }[]`. Create with the kernel's `recordingCopyOf`. |
| `WaproConfig` | Numeric `companyId`, `bankAccountNumber`, `userId`, `counterPartyId`, `stockId`. |

### Sales channel data

`channelOrderSchema` parses a `ChannelOrder`. Required keys are listed below. A nullable value still needs its key.

| Keys | Shape and checks |
| --- | --- |
| `externalId`, `placedAt`, `sourceUpdatedAt`, `cancelledAt` | Nonempty string, two dates and a nullable buyer or channel cancellation date. |
| `buyer`, `recipient` | Nullable strings `firstName`, `lastName`, `companyName`, `email`, `phoneNumber`. Require full name or company. Address has `street`, `postalCode`, `city`, `countryCode`. Buyer allows null address and adds nullable `externalId` for guests. |
| `delivery` | `{ method: { externalId, name }, cost, packages, pickupPoint }`. Positive package count. Pickup is null or has nullable external id, name and description plus address. |
| `positions` | Unique line ids. Each has `externalId`, `offerExternalId`, `title`, nullable `imgSrc`, nonnegative whole `quantity` and `unitPrice`. Zero means removed. |
| `shipments` | Unique `externalId`, `trackingNumbers: { number, carrier }[]`, `positions: { externalId, quantity }[]`. Only lines in this order. A count is positive or null for unknown. |
| `payments` | Array of `{ externalId, status, amount, paidAt }`. Ids unique including at most one null. `paidAt` nullable. |
| `paymentType`, `requiredDocumentType`, `total`, `buyerNote`, `sellerNote` | Use the status lists above and nullable text notes. While items remain, total must equal line amounts plus delivery cost. |
| `fulfillmentStatus` | Last-seen value or null. CANCELLED means seller cancellation. With no positive quantity either this or `cancelledAt` must report cancellation. |

| Other export | Shape |
| --- | --- |
| `channelOfferSchema`, `ChannelOffer` | `{ externalId, title, imgSrc }` with nullable image. |
| `recordedChannelOrderSchema`, `RecordedChannelOrder` | Order external id, source time, cancellation date, fulfillment status, shipments and only line ids and quantities. Same cancellation and shipment checks. |
| `channelOrderFailureSchema`, `ChannelOrderFailure` | `{ externalId, sourceUpdatedAt, cancelled, reason, recordedOrder }`. Last field holds a lighter copy if possible, otherwise null. |
| `parsedOrdersSchema`, `ParsedOrders` | `{ orders: ChannelOrder[], recordedOrders: RecordedChannelOrder[], failures: ChannelOrderFailure[] }`. |
| `PulledOrders`, `PulledNewOrders` | Parsed lists plus `offers: ChannelOffer[]` and `leftOut: string \| null` explaining omissions. New pulls add `nextCursor: string`. |
| `PullNewOrdersInput`, `TrackOrdersInput` | `{ cursor: string \| null }` or `{ orders: { externalId, sourceUpdatedAt, recorded: boolean }[] }`. Null cursor starts the first pull. |
| `FulfillmentPush`, `PushFulfillmentInput` | One change has `externalId`, last-seen status or SHIPPED or null in `status`, `invalidTrackingNumbers` and `validTrackingNumbers` as string arrays, and `newTrackingNumbers` with number, carrier and external line ids and quantities under `positions`. Input wraps changes in `{ orders: FulfillmentPush[] }`. |
| `pushedFulfillmentsSchema`, `PushedFulfillments` | `pushed` entries have `externalId`, `status`, `addedTrackingNumbers: string[]`. `failures` have `externalId`, `reason`, `retryable`. An omitted order was not sent. |

`SalesChannelAdapter` defines three async methods per connected shop. `pullNewOrders(PullNewOrdersInput)` resolves to `PulledNewOrders` with the full check. `trackOrders(TrackOrdersInput)` resolves to `PulledOrders` with lighter checks for flagged orders. `pushFulfillment(PushFulfillmentInput)` resolves to `PushedFulfillments`. Adapter errors can reject a call. Save partial pulls but keep the cursor when `leftOut` reports omissions.

### Dashboard

| Export | Shape |
| --- | --- |
| `Totals`, `PeriodSales` | `{ orders, revenue }`. Period sales adds `before: Totals` and `refunded: { orders, amount }`. |
| `offerStockSchema`, `OfferStock` | `{ id, title, imgSrc, stock, daysLeft }` with nullable image, available units and days. |
| `offerSalesSchema`, `OfferSales` | Stock plus `units`, `revenue`, `unitsBefore`. |
| `analyticsSchema`, `Analytics` | `sales` and `offers` keyed by today, week and month with period sales and up to ten offer sales respectively. Also `hours` (24), `days`, `recording` (14), `lowStock`, nullable `stockSyncedAt`, `ordersByHour` (7 × 24) and `deliveries`. See [analytics](../analytics/README.md). |
| `overviewSchema`, `Overview` | Analytics plus `calculatedAt: Date`. |
| `TASK_KINDS`, `TaskKind` | List and union of failure, unlinked, refund, receipt, invoice and send. |
| `taskSchema`, `Task` | `{ id, kind, orderId, buyer, items, reason, waitingSinceAt }`. Id and kind identify a task. Order id, buyer and reason can be null. Items carry title and positive quantity. |

## How to use

Parse a mapped order at the adapter boundary. Validate the dashboard's data after restoring dates.

```ts
import { channelOrderSchema, fullOrderSchema, type ChannelOrder } from '@wae/contract';
import * as v from 'valibot';

const readMapped = (value: unknown): ChannelOrder => v.parse(channelOrderSchema, value);
const readWorklist = (data: unknown) => v.parse(v.array(fullOrderSchema), data);
```

Run the package tests from the workspace root with `pnpm vitest run --project @wae/contract`.
