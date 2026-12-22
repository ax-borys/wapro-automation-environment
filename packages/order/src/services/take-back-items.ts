import type { Tx } from '@wae/db';
import { positionsTable, returnsTable } from '@wae/db';
import {
   isPositionHandedOver,
   refundableQuantity,
   returnableQuantity,
} from '@wae/kernel';
import { newId } from '@wae/lib';
import { eq } from 'drizzle-orm';
import type { OrderFacts } from './order-facts';

type FactsPosition = OrderFacts['positions'][number];

async function returnRefundedItems(
   tx: Tx,
   position: FactsPosition,
   refundId: string,
   quantity: number,
): Promise<void> {
   await tx
      .update(positionsTable)
      .set({
         refundedQuantity: Math.min(
            refundableQuantity(position),
            position.refundedQuantity + quantity,
         ),
      })
      .where(eq(positionsTable.id, position.id));

   let linked = 0;

   for (const earlier of position.returns) {
      if (earlier.refundId === null && linked < quantity) {
         await tx
            .update(returnsTable)
            .set({ refundId })
            .where(eq(returnsTable.id, earlier.id));
         linked += earlier.quantity;
      }
   }

   const rest = Math.min(quantity - linked, returnableQuantity(position));

   if (rest > 0) {
      await tx.insert(returnsTable).values({
         id: newId(),
         positionId: position.id,
         quantity: rest,
         refundId,
      });
   }
}

export const removeRefundedItems = (
   tx: Tx,
   position: FactsPosition,
   quantity: number,
) =>
   tx
      .update(positionsTable)
      .set({
         removedQuantity: Math.min(
            position.quantity,
            position.removedQuantity + quantity,
         ),
      })
      .where(eq(positionsTable.id, position.id));

/**
 * What a refund does to the items: ones handed over are recorded as returned
 * (staff can undo that), the others are removed.
 */
export async function takeBackRefundedItems(
   tx: Tx,
   order: OrderFacts,
   position: FactsPosition,
   { refundId, quantity }: { refundId: string; quantity: number },
): Promise<void> {
   await (isPositionHandedOver(order, position.id)
      ? returnRefundedItems(tx, position, refundId, quantity)
      : removeRefundedItems(tx, position, quantity));
}
