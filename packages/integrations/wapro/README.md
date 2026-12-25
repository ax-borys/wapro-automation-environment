# @wae/wapro

Connects to WAPRO Mag through SQL Server. It reads products and trade documents and creates receipts through WAPRO's procedures. The API and receipt service own the local order and its SQLite writes.

## Core concepts

A WAPRO receipt is a trade document of type `PR` for a company. WAE puts the local `orderId` and the staff-facing `channelOrderId` in a SYSTEM block in the notes. That gives retries a way to find the receipt after a lost connection or a failed local commit.

Position prices are in PLN. Expected totals for receipt checks are in grosze. The printed fiscal number stays in WAE.

## How it works

The first real operation connects the pool. Connection and acquisition timeouts are ten seconds and the request timeout is thirty seconds. The API probes WAPRO before entering the SQLite queue for recording.

A batch runs in one SQL Server transaction. For each order the service reads settings and looks for receipts whose notes mention its local id. One approved, matching receipt with a readable block and the same gross total is reused. Several candidates, damaged ownership data, missing approval or a different total stop the batch. With no candidate the service creates the header, adds positions using WAPRO units, accepts the document and verifies its number and gross total.

The service calls `save` before committing. Its rejection aborts the WAPRO transaction. When saving in SQLite, use the already open transaction and make this its last write. The two commits are separate. Preserve ids and notes for [retry after a partial commit](../../../docs/architecture/orders.md).

## Requirements

Use Node, `mssql`, Drizzle and a WAPRO user with access to the tables and procedures in [install.sql](../../../install.sql). Integrations cannot import domain packages. The [API connection setup](../../../apps/api/src/config/init-wapro-db.ts) reads `DB_HOST`, `DB_USER`, `DB_PASSWORD` and `DB_NAME` for the server, login, password and database. Optional port is available to direct callers.

[Receipt configuration](../../../apps/api/src/config/wapro-config.ts) reads numeric `WAPRO_COMPANY_ID`, `WAPRO_BANK_ACCOUNT_NUMBER_ID`, `WAPRO_USER_ID`, `WAPRO_COUNTER_PARTY_ID` and `WAPRO_STOCK_ID` for the company, bank account, operator, customer and warehouse. These are required by the API even with mock services.

`WAPRO_MOCKING_SERVICE_MODE` selects the implementation at module load. Mock mode needs no pool. It supplies sample products, accepts invoice lookups starting with `FV` and receipt numbers starting with `P/`, and remembers generated numbers in memory after a successful callback. It skips real document and amount checks.

## API

### Connection and reads

| Export | Signature and result |
| --- | --- |
| `isWaproMocked` | Boolean indicating the chosen implementation. |
| `initWaproDb({ server, port?, user, password, database }): void` | Configures a pool once. Subsequent calls keep the original configuration. |
| `closeConnection(): Promise<void>` | Closes the pool if initialized. Does not reset the stored configuration. |
| `checkWapro(): Promise<void>` | Probes the connection with a simple query. |
| `getProducts()` | Promise of rows with numeric `id`, `stock`, string `name`, `tax` and, in real results, numeric `unitId`. The API converts tax and id and validates the snapshot. |
| `hasDocumentWithNumber(number: string): Promise<boolean>` | Checks for any trade document by number, without company, type or amount filters. |
| `checkReceipt(companyId, number, { orderId, channelOrderId, total }): Promise<string>` | Returns the stored number of a chosen receipt. A manual receipt needs no SYSTEM block. Missing receipt, another order's readable block or a different total yields `CONFLICT`. |

### Writing and errors

| Export | Shape or result |
| --- | --- |
| `ReceiptPosition` | Numeric `productId`, `quantity`, `priceNetto`, `priceBrutto` and string `vatCode` of `0`, `8` or `23`. |
| `ReceiptInput` | Numeric `companyId`, `bankAccountNumber`, `counterPartyId`, `userId`, `stockId`, both string order ids, `paymentDeadline: Date`, `positions: ReceiptPosition[]`, `pricingType` (Brutto or Netto) and `paymentFormat` (przelew, gotówka, pobranie or przedpłata). |
| `ReceiptNumbers` | `ReadonlyMap<string, string>` from local order id to WAPRO number. |
| `recordReceipts<T>(receipts: ReceiptInput[], save: (numbers: ReceiptNumbers) => Promise<T>): Promise<T>` | Returns the callback result. Pass one entry per order. Missing product units, receipt conflicts, wrong totals or recognized procedure refusals reject with `CONFLICT`. |
| `WaproError<D>(code, message, cause?, details?)` | Upstream error class with provider `wapro` and optional record details. Connection loss and timeouts become `UPSTREAM_TIMEOUT`. |

Real operations without initialization throw a runtime error. Other driver, Valibot and callback errors can propagate.

## How to use

The receipt service passes its local insert as the callback. Keep the two units of money separate when checking a manual receipt.

```ts
import type { Order, WaproConfig } from '@wae/contract';
import { checkReceipt } from '@wae/wapro';

function chosen(config: WaproConfig, order: Order, number: string) {
   return checkReceipt(config.companyId, number, {
      orderId: order.id, channelOrderId: order.externalId, total: order.total,
   });
}
```

Run the package tests from the workspace root with `pnpm vitest run --project @wae/wapro`.
