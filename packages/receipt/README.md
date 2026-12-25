# @wae/receipt

Creates receipts in WAPRO or links ones staff already made. It stores their numbers in SQLite. The API handles order status and the outer transaction.

## Core concepts

The WAPRO receipt `number` and the printed `fiscalNumber` identify different things. WAE keeps the fiscal number locally. Each must be unique, and an order gets one receipt. Supplying a receipt number selects a document staff made. Omitting it requests automatic recording.

## How it works

1. Reuse local receipts with the same fiscal number and, when provided, the same receipt number ignoring case. Reject conflicts before creating new receipts.
2. For a chosen number, check the company's receipt, total and any readable ownership note through WAPRO. Save the canonical number. This path does not require product links.
3. For automatic recording, expand each remaining product position into its linked WAPRO products. Include paid delivery through its mapped product. Divide each unit price in whole grosze across products, then across pieces of each product. Give remainder grosze to earlier shares. Group equal prices within a share and convert gross and rounded net prices to PLN. Verify the gross sum against the order.
4. Send gross pricing. Prepaid orders use `przedpłata` and the next boundary of a 14-day cycle. Postpaid orders use `pobranie` and a week. WAPRO calls back with numbers before committing, so a failed local insert can roll back both writes.

WAPRO commits first. If SQLite then fails, retry with the same order ids. WAPRO can find the receipt by the SYSTEM block in its notes. See [recording and recovery](../../docs/architecture/orders.md).

## Requirements

The API checks WAPRO before opening a `@wae/db` transaction. It passes the same `Tx` through order recording and invoice approval, then calls `createReceipts` as the **last write**. Reload orders after commit. Supply parsed input and a `WaproConfig` from `@wae/contract` with company, bank account, user, counterparty and stock ids. Use numeric WAPRO external product ids. The kernel supplies remaining quantities and the library splits prices. Imports of domain packages and `@wae/allegro` are forbidden.

## API

| Export | Input and result |
| --- | --- |
| `createReceiptInputSchema`, `CreateReceiptInput` | Valibot schema and output `{ orderId: string, fiscalNumber: string, number?: string }`. UUID order id and trimmed nonblank numbers. |
| `createReceiptsInputSchema` | Nonempty array with distinct order ids, fiscal numbers and supplied receipt numbers. The last check ignores case. |
| `createReceipts(tx, input: CreateReceiptInput[], config: WaproConfig): Promise<Receipt[]>` | Returns existing receipts followed by new links. Match by order id. |
| `updateFiscalNumberInputSchema` | `{ id: string, fiscalNumber: string }` with the **receipt** UUID and trimmed nonblank number. |
| `updateFiscalNumber(tx, input): Promise<Receipt>` | Corrects the local number, including a repeat with the same value. |

Unknown orders or receipts throw `invalidReference`. Number collisions or different repeat data throw `conflict`. Wrong document type, missing links, no lines or a mismatched calculated total throw `businessRuleViolation`. A missing callback number throws `Error`. Database errors and [WAPRO errors](../integrations/wapro/README.md) propagate.

## How to use

This is the receipt-only case in the API. Supply one validated request per matching recording copy.

```ts
import type { RecordingCopy, WaproConfig } from '@wae/contract';
import { db } from '@wae/db';
import { recordOrders } from '@wae/order';
import { createReceipts, type CreateReceiptInput } from '@wae/receipt';
import { checkWapro } from '@wae/wapro';

async function record(copies: RecordingCopy[], requests: CreateReceiptInput[], config: WaproConfig) {
   await checkWapro();
   return db.transaction(async tx => {
      await recordOrders(tx, copies);
      return createReceipts(tx, requests, config);
   });
}
```

Run the package tests from the workspace root with `pnpm vitest run --project @wae/receipt`.
