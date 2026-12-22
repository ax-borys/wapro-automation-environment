import { idSchema } from '@wae/contract';
import type { Tx } from '@wae/db';
import {
   recordReturn,
   recordReturnInputSchema,
   undoReturn,
} from '@wae/order';
import * as v from 'valibot';

/** What came back and what didn't after all, saved together or not at all. */
export const returnsInputSchema = v.object({
   orderId: idSchema,
   returns: v.array(recordReturnInputSchema),
   /** Ids of the returns to undo. */
   undone: v.array(idSchema),
});

export async function saveReturns(
   tx: Tx,
   { orderId, returns, undone }: v.InferOutput<typeof returnsInputSchema>,
): Promise<Array<string>> {
   // First, so that the same items can be recorded anew.
   for (const returnId of undone) {
      await undoReturn(tx, { returnId });
   }

   for (const line of returns) {
      await recordReturn(tx, line);
   }

   return [orderId];
}
