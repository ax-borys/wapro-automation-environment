import { positionsTable } from '@wae/db';
import type { Tx } from '@wae/db';
import { idSchema } from '@wae/contract';
import { businessRuleViolation } from '@wae/error';
import { restorableQuantity } from '@wae/kernel';
import { eq } from 'drizzle-orm';
import * as v from 'valibot';
import { loadOrderFacts, orderOfPosition } from '../services/order-facts';
import { requestPush } from '../services/request-push';
import { saveOrderTotal } from '../services/save-order-total';
import { settleOrder } from '../services/settle-order';

export const restoreItemsInputSchema = v.object({
   positionId: idSchema,
   /** How many of the removed items stay in the order. 0 = undo. */
   quantity: v.pipe(v.number(), v.integer(), v.minValue(0)),
});

/**
 * Staff keep items the channel removed: they're shipped, and on the receipt.
 * Later pulls don't remove them again. Only before recording: after that,
 * removed items aren't on the receipt, or are refunded. The channel has to be
 * told when that changes the shipping status.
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

   if (order.status !== 'PENDING') {
      throw businessRuleViolation(
         `Order ${order.externalId} is ${order.status}: removed items can be ` +
            'restored only while it is PENDING.',
      );
   }

   const removed = restorableQuantity(order, position);

   if (input.quantity > removed) {
      throw businessRuleViolation(
         `At most ${removed} items of this position can be restored.`,
      );
   }

   const removedQuantity = removed - input.quantity;

   if (position.quantity - removedQuantity < position.returnedQuantity) {
      throw businessRuleViolation(
         'Some of these items came back. Undo their return first.',
      );
   }

   await tx
      .update(positionsTable)
      .set({ removedQuantity, restoredQuantity: input.quantity })
      .where(eq(positionsTable.id, position.id));
   await saveOrderTotal(tx, order.id);
   await settleOrder(tx, order.id);

   const { fulfillment } = await loadOrderFacts(tx, order.id);

   if (fulfillment?.status !== order.fulfillment?.status) {
      await requestPush(tx, [order.id]);
   }

   return [order.id];
}
