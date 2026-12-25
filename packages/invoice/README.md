# @wae/invoice

Links orders to invoice numbers staff already issued in WAPRO. The API records the orders in the same SQLite transaction.

## How it works

Each order and number can appear in only one link. An exact repeat returns that link without another WAPRO lookup. For a new link, WAPRO checks whether a trade document with that number exists. The lookup checks neither its type nor its total.

## Requirements

Pass a `Tx`, parsed input and an initialized or mocked `@wae/wapro`. Let errors escape the transaction to roll back earlier links. Domain packages and `@wae/allegro` cannot be imported here.

## API

- `approveInvoiceInputSchema` parses `{ orderId: UUID, number: string }`. It trims the number and rejects blanks. `ApproveInvoiceInput` is its output type.
- `approveInvoicesInputSchema` requires a nonempty array of those entries.
- `approveInvoices(tx, input: ApproveInvoiceInput[]): Promise<Invoice[]>` processes entries in order. A different pairing throws `conflict`, an unknown order `invalidReference`, and a wrong document requirement or missing WAPRO document `businessRuleViolation`. WAPRO and database failures propagate.

## How to use

The [API](../../apps/api/src/order/record.ts) probes WAPRO before the transaction. It links invoices after recording and before creating any receipts. This example handles one validated recording copy.

```ts
import type { RecordingCopy } from '@wae/contract';
import { db } from '@wae/db';
import { approveInvoices, approveInvoicesInputSchema } from '@wae/invoice';
import { recordOrders } from '@wae/order';
import { checkWapro } from '@wae/wapro';
import * as v from 'valibot';

async function recordInvoice(copy: RecordingCopy, number: string) {
   const input = v.parse(approveInvoicesInputSchema, [{ orderId: copy.orderId, number }]);
   await checkWapro();
   return db.transaction(async tx => {
      await recordOrders(tx, [copy]);
      return approveInvoices(tx, input);
   });
}
```

Run the package tests from the workspace root with `pnpm vitest run --project @wae/invoice`.
