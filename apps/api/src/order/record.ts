import type { FullOrder } from '@wae/contract';
import { db } from '@wae/db';
import { approveInvoices, approveInvoicesInputSchema } from '@wae/invoice';
import {
   getOrders,
   recordOrders,
   recordOrdersInputSchema,
} from '@wae/order';
import { createReceipts, createReceiptsInputSchema } from '@wae/receipt';
import { checkWapro } from '@wae/wapro';
import * as v from 'valibot';
import { waproConfig } from '../config/wapro-config';

export const recordInputSchema = v.pipe(
   v.object({
      /** What staff saw of each order: it may have changed since. */
      orders: recordOrdersInputSchema,
      receipts: v.optional(createReceiptsInputSchema),
      invoices: v.optional(approveInvoicesInputSchema),
   }),
   v.check(
      ({ orders, receipts = [], invoices = [] }) => {
         const ids = new Set(orders.map(({ orderId }) => orderId));
         const documents = [...receipts, ...invoices];
         // The same document twice would hide that another order has none.
         const documented = new Set(documents.map(({ orderId }) => orderId));

         return (
            documents.length === ids.size &&
            documented.size === ids.size &&
            documents.every(({ orderId }) => ids.has(orderId))
         );
      },
      'Each order needs one receipt or invoice.',
   ),
);

/** Records the orders with their receipts and invoices: all or none. */
export async function recordWithDocuments({
   orders,
   receipts = [],
   invoices = [],
}: v.InferOutput<typeof recordInputSchema>): Promise<Array<FullOrder>> {
   const ids = orders.map(({ orderId }) => orderId);

   // Before our transaction: everything else in WAE waits for that one.
   await checkWapro();

   await db.transaction(async (tx) => {
      await recordOrders(tx, orders);
      await approveInvoices(tx, invoices);

      // Last: WAPRO commits inside, right before our transaction does.
      if (receipts.length) {
         await createReceipts(tx, receipts, waproConfig);
      }
   });

   // Not in the transaction above: a failed read would undo our side only.
   return db.transaction((tx) => getOrders(tx, ids));
}
