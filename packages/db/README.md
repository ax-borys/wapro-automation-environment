# @wae/db

Defines WAE's SQLite tables, Drizzle relations, client and migrations. WAPRO Mag uses a separate SQL Server connection in [@wae/wapro](../integrations/wapro/README.md).

## Core concepts

Local ids are text UUIDs supplied by callers with `newId()`. The offer-to-product link uses a composite key. External ids belong to a channel, source or parent row. Timestamp columns use milliseconds and expose `Date` values. Order money is in grosze.

## How it works

Each database instance queues its `transaction` calls. SQLite has one writer and recording can wait for WAPRO. The next transaction starts even if the previous one failed. Let exceptions escape to roll back. **Never await another transaction on the same instance inside one** because it queues behind the caller. Pass the current `tx` through. Direct client queries and separate instances do not share this queue.

The [API startup](../../apps/api/src/config/init-db.ts) resolves `DB_FILE_PATH` relative to the process working directory, initializes the singleton and awaits migration. Initialization alone does not migrate. Schema changes require a Drizzle migration alongside the built package. The cancellation migration marks existing buyer dates and seller cancellations already applied as `COUNTED`.

For a legacy database, see the [conversion notes](../../docs/architecture/orders.md) and [open production migration issue](../../docs/issues/0001-old-recorded-orders-come-back.md). Old recorded orders can reappear as work after sync.

## Requirements

Use the root entry in Node with Drizzle, `@libsql/client`, a writable SQLite path and the packaged `drizzle/` migrations. Use `@wae/db/schemas` for definitions without loading the client. The kernel cannot import either entry. Keep channel calls outside transactions.

## API

### Client at `@wae/db`

| Export | Result |
| --- | --- |
| `createDb(pathToDbFile: string): Db` | Independent Drizzle client for a filesystem path. Close its `$client` when done. |
| `Db`, `Tx` | Client type and the transaction callback's first argument. `database.transaction(async tx => result)` resolves to the callback result. |
| `initDb(pathToDbFile: string): Db` | Initializes once. Later calls return the first instance even for another path. |
| `db`, `filePath` | Proxy to the initialized client and the selected path. Reading a proxy property before initialization throws `Error`. Read `filePath` after initialization. |
| `isOldDb(database: Db): Promise<boolean>` | Detects the old structure by checking for the `recipients` table. |
| `migrateDb(database: Db): Promise<void>` | Creates or updates tables. Safe to repeat. Throws `Error` for the old structure. Driver and migration errors propagate. |

### Schema at both `@wae/db/schemas` and `@wae/db`

These are Drizzle table objects. Use `typeof ordersTable.$inferSelect` for the row shape or `.$inferInsert` for inserts. `relations` defines the graph used by `tx.query`, including joins on channel and external id for failures and tracking.

| Tables | Contents and keys |
| --- | --- |
| `channelsTable` | Unique type and external id, name, cursor, sync and connection times, disable time and windows in seconds. |
| `ordersTable` | Unique channel and external id. Buyer, payment and document choices, total, notes, placement and source times. Recording and cancellation fields must agree with status. `sourceCancelledAt` is present exactly when `buyerCancellation` is. `sellerCancellation` is independent. |
| `contactsTable`, `addressesTable`, `pickupPointsTable` | Per-order buyer and recipient details. Contact address optional, pickup address required. |
| `deliveryMethodsTable`, `fulfillmentsTable` | Unique channel method with optional product. One fulfillment per order with recipient, method, optional pickup, packages, status, last channel status, push time and shipping dates. |
| `positionsTable` | Product with offer or single delivery with method. Unique order and external id. Price, quantity, source, removed, restored, charged and returned counts. |
| `paymentsTable`, `refundsTable` | Incoming amounts by order and external id. Positive refunds by order, optional position and quantity. Services enforce aggregate caps. |
| `shipmentsTable`, `shipmentPositionsTable`, `trackingNumbersTable` | Parcels per order, unique shipment/position pairs with channel and staff counts, unique numbers within a shipment with source, presence and mark fields. |
| `offersTable`, `productsTable`, `itemsTable` | Channel listings, ERP products unique by source and external id, and quantities keyed by offer and product ids. |
| `receiptsTable`, `invoicesTable` | Each table has unique order ids and document numbers. Receipts also require unique fiscal numbers. |
| `trackedOrdersTable`, `importFailuresTable` | Unique channel and external id even before an order exists. Tracking has source time, end and override. Failure has reason, dismissal time and override. |

The following readonly arrays define allowed values. Application code can take them from [@wae/contract](../contract/README.md).

| Export | Values |
| --- | --- |
| `CHANNEL_TYPES`, `POSITION_KINDS` | ALLEGRO, SHOP / PRODUCT, DELIVERY |
| `RECORDED_STATUSES`, `ORDER_STATUSES` | RECORDED, PARTIALLY_REFUNDED, REFUNDED. The latter also has PENDING and CANCELLED. |
| `CANCELLED_BY`, `TRACKING_SOURCES` | STAFF and CHANNEL |
| `CANCELLATION_STATES` | OPEN, COUNTED, OVERRULED |
| `PAYMENT_TYPES`, `PAYMENT_STATUSES`, `DOCUMENT_TYPES` | PREPAID, POSTPAID / PENDING, PAID, CANCELLED / RECEIPT, INVOICE |
| `CHANNEL_FULFILLMENT_STATUSES`, `LAST_SEEN_STATUSES` | PENDING, PREPARING, READY, SUSPENDED. Last seen also includes CANCELLED. |
| `FULFILLMENT_STATUSES` | Channel fulfillment statuses plus PARTIALLY_SHIPPED, SHIPPED, PARTIALLY_RETURNED, RETURNED, DELIVERED, CANCELLED. |

## How to use

Read local product rows after API initialization.

```ts
import { db } from '@wae/db';
import { productsTable } from '@wae/db/schemas';

const products = await db.transaction(tx => tx.select().from(productsTable));
```

Run the package tests from the workspace root with `pnpm vitest run --project @wae/db`.
