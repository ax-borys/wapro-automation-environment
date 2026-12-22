import type { Receipt } from '@wae/contract';
import { idSchema } from '@wae/contract';
import type { Tx } from '@wae/db';
import { receiptsTable } from '@wae/db';
import { invalidReference } from '@wae/error';
import { eq } from 'drizzle-orm';
import * as v from 'valibot';
import { fiscalNumberSchema } from './create-receipts';
import { assertFiscalNumberFree } from './fiscal-numbers';

export const updateFiscalNumberInputSchema = v.object({
   /** The receipt's id. */
   id: idSchema,
   fiscalNumber: fiscalNumberSchema,
});

/** Corrects a typo. Only here: WAPRO doesn't know the fiscal number. */
export async function updateFiscalNumber(
   tx: Tx,
   { id, fiscalNumber }: v.InferOutput<typeof updateFiscalNumberInputSchema>,
): Promise<Receipt> {
   const [receipt] = await tx
      .select()
      .from(receiptsTable)
      .where(eq(receiptsTable.id, id));

   if (!receipt) {
      throw invalidReference(`There is no receipt with such id: #${id}`);
   }

   await assertFiscalNumberFree(tx, { orderId: receipt.orderId, fiscalNumber });

   const [updated] = await tx
      .update(receiptsTable)
      .set({ fiscalNumber })
      .where(eq(receiptsTable.id, id))
      .returning();

   return updated;
}
