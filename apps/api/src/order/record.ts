import type { FullOrder } from '@wae/contract';
import { db } from '@wae/db';
import { approveInvoices, approveInvoicesInputSchema } from '@wae/invoice';
import { getOrders, recordOrders } from '@wae/order';
import { createReceipts, createReceiptsInputSchema } from '@wae/receipt';
import * as v from 'valibot';
import { waproConfig } from '../config/wapro-config';

export const recordInputSchema = v.pipe(
   v.object({
      receipts: v.optional(createReceiptsInputSchema),
      invoices: v.optional(approveInvoicesInputSchema),
   }),
   v.check(
      ({ receipts, invoices }) => Boolean(receipts ?? invoices),
      'Choose at least one order.',
   ),
);

/** Records the orders with their receipts and invoices: all or none. */
export async function recordWithDocuments({
   receipts = [],
   invoices = [],
}: v.InferOutput<typeof recordInputSchema>): Promise<Array<FullOrder>> {
   const ids = [...receipts, ...invoices].map(({ orderId }) => orderId);

   await db.transaction(async (tx) => {
      await recordOrders(tx, ids);
      await approveInvoices(tx, invoices);

      // Last: WAPRO commits inside, right before our transaction does.
      if (receipts.length) {
         await createReceipts(tx, receipts, waproConfig);
      }
   });

   // Not in the transaction above: a failed read would undo our side only.
   return db.transaction((tx) => getOrders(tx, ids));
}
