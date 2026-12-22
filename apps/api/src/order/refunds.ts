import { idSchema } from '@wae/contract';
import { recordReturnInputSchema, refundOrderInputSchema } from '@wae/order';
import * as v from 'valibot';

/**
 * Refunds of one order, saved together: e.g. each removed item and the
 * delivery. All are saved or none.
 */
export const refundsInputSchema = v.object({
   orderId: refundOrderInputSchema.entries.orderId,
   refunds: v.pipe(
      v.array(v.omit(refundOrderInputSchema, ['orderId'])),
      v.nonEmpty('Choose what to refund.'),
   ),
});

/** What came back and what didn't after all, saved together or not at all. */
export const returnsInputSchema = v.object({
   orderId: idSchema,
   returns: v.array(recordReturnInputSchema),
   /** Ids of the returns to undo. */
   undone: v.array(idSchema),
});
