import type { Receipt } from '@wae/contract';
import type { Tx } from '@wae/db';
import { ordersTable, receiptsTable } from '@wae/db';
import { conflict } from '@wae/error';
import { and, eq, ne } from 'drizzle-orm';

/** A receipt from WAPRO belongs to one order only. */
export async function assertReceiptFree(
   tx: Tx,
   { orderId, number }: Pick<Receipt, 'orderId' | 'number'>,
): Promise<void> {
   const [taken] = await tx
      .select({ order: ordersTable.externalId })
      .from(receiptsTable)
      .innerJoin(ordersTable, eq(ordersTable.id, receiptsTable.orderId))
      .where(
         and(
            eq(receiptsTable.number, number),
            ne(receiptsTable.orderId, orderId),
         ),
      );

   if (taken) {
      throw conflict(`Receipt ${number} belongs to order ${taken.order}.`);
   }
}

/** A fiscal number is printed on one receipt only. */
export async function assertFiscalNumberFree(
   tx: Tx,
   { orderId, fiscalNumber }: Pick<Receipt, 'orderId' | 'fiscalNumber'>,
): Promise<void> {
   const [taken] = await tx
      .select({ number: receiptsTable.number })
      .from(receiptsTable)
      .where(
         and(
            eq(receiptsTable.fiscalNumber, fiscalNumber),
            ne(receiptsTable.orderId, orderId),
         ),
      );

   if (taken) {
      throw conflict(
         `Fiscal number ${fiscalNumber} belongs to receipt ${taken.number}.`,
      );
   }
}
