import { positionsTable } from '@wae/db';
import { businessRuleViolation } from '@wae/error';
import { isPositionHandedOver, refundableQuantity } from '@wae/kernel';
import type { Tx } from '@wae/db';
import { idSchema } from '@wae/contract';
import { eq } from 'drizzle-orm';
import * as v from 'valibot';
import { orderOfPosition } from '../services/order-facts';
import { settleOrder } from '../services/settle-order';

const returnedPositionSchema = v.object({
   positionId: idSchema,
   /** How many came back in total. Lower than before = some didn't after all. */
   quantity: v.pipe(v.number(), v.integer(), v.minValue(0)),
});

async function setReturnedQuantity(
   tx: Tx,
   { positionId, quantity }: v.InferOutput<typeof returnedPositionSchema>,
): Promise<string> {
   const order = await orderOfPosition(tx, positionId);
   const position = order.positions.find((p) => p.id === positionId);

   if (!position || position.kind !== 'PRODUCT') {
      throw businessRuleViolation('Only items can come back.');
   }

   if (quantity > position.returnedQuantity) {
      if (!isPositionHandedOver(order, positionId)) {
         throw businessRuleViolation(
            'These items were never handed over, so they cannot come back.',
         );
      }

      const most = refundableQuantity(position);

      if (quantity > most) {
         throw businessRuleViolation(
            `At most ${most} of these items can come back.`,
         );
      }
   }

   await tx
      .update(positionsTable)
      .set({ returnedQuantity: quantity })
      .where(eq(positionsTable.id, positionId));
   await settleOrder(tx, order.id);

   return order.id;
}

export const setReturnedItemsInputSchema = v.object({
   positions: v.pipe(v.array(returnedPositionSchema), v.nonEmpty()),
});

/**
 * Items that actually came back, whether or not they're refunded yet. Also
 * undoes it, e.g. for refunded items that never came back.
 */
export async function setReturnedItems(
   tx: Tx,
   { positions }: v.InferOutput<typeof setReturnedItemsInputSchema>,
): Promise<Array<string>> {
   const orderIds = new Set<string>();

   for (const position of positions) {
      orderIds.add(await setReturnedQuantity(tx, position));
   }

   return [...orderIds];
}
