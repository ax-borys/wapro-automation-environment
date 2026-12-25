import { ordersTable, positionsTable } from '@wae/db';
import type { Tx } from '@wae/db';
import { idSchema } from '@wae/contract';
import { businessRuleViolation } from '@wae/error';
import { cancellationsAfterRestoring, restorableQuantity } from '@wae/kernel';
import { eq } from 'drizzle-orm';
import * as v from 'valibot';
import { loadOrderFacts, orderOfPosition } from '../services/order-facts';
import { requestPush } from '../services/request-push';
import { settleOrder } from '../services/settle-order';

export const restoreItemsInputSchema = v.object({
   positionId: idSchema,
   /** How many of the removed items stay in the order. 0 = undo. */
   quantity: v.pipe(v.number(), v.integer(), v.minValue(0)),
});

/**
 * Staff keep items the channel cancelled, or that left with a refund: they're
 * shipped, and before recording they go on the receipt. A refund stays. Later
 * pulls don't remove them again. Undone, they're removed again once nothing
 * holds them. Items removed before recording can't be restored after it: they
 * aren't on the receipt. With nothing left on the channel, it also says whether
 * staff go on with a cancelled order. The channel has to be told when that
 * changes the shipping status.
 */
export async function restoreItems(
   tx: Tx,
   input: v.InferOutput<typeof restoreItemsInputSchema>,
): Promise<Array<string>> {
   const order = await orderOfPosition(tx, input.positionId);
   const position = order.positions.find((p) => p.id === input.positionId);

   if (!position || position.restoredQuantity === input.quantity) {
      return [order.id];
   }

   if (order.status === 'CANCELLED') {
      throw businessRuleViolation(
         `Order ${order.externalId} is cancelled. Restore it first.`,
      );
   }

   const most = restorableQuantity(order, position);

   if (input.quantity > most) {
      throw businessRuleViolation(
         `At most ${most} items of this position can be restored.`,
      );
   }

   await tx
      .update(positionsTable)
      .set({
         // An item can't be both. settleOrder() decides about the others.
         removedQuantity: Math.min(
            position.removedQuantity,
            position.quantity - input.quantity,
         ),
         restoredQuantity: input.quantity,
      })
      .where(eq(positionsTable.id, position.id));
   await settleOrder(tx, order.id);

   const settled = await loadOrderFacts(tx, order.id);

   await tx
      .update(ordersTable)
      .set(cancellationsAfterRestoring(settled))
      .where(eq(ordersTable.id, order.id));

   if (settled.fulfillment?.status !== order.fulfillment?.status) {
      await requestPush(tx, [order.id]);
   }

   return [order.id];
}
