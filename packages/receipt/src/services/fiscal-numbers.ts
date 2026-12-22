import type { Receipt } from '@wae/contract';
import type { Tx } from '@wae/db';
import { receiptsTable } from '@wae/db';
import { conflict } from '@wae/error';
import { and, eq, ne } from 'drizzle-orm';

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
