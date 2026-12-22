import type { Tx } from '@wae/db';
import { positionsTable } from '@wae/db';
import {
   isPositionHandedOver,
   refundableQuantity,
   returnableQuantity,
} from '@wae/kernel';
import { eq } from 'drizzle-orm';
import type { OrderFacts } from './order-facts';

type FactsPosition = OrderFacts['positions'][number];

async function returnRefundedItems(
   tx: Tx,
   position: FactsPosition,
   quantity: number,
): Promise<void> {
   const { refundedQuantity, returnedQuantity } = position;
   // Items that came back earlier and weren't refunded yet aren't added again.
   const notRefunded = Math.max(0, returnedQuantity - refundedQuantity);
   const added = Math.min(quantity - notRefunded, returnableQuantity(position));

   await tx
      .update(positionsTable)
      .set({
         refundedQuantity: Math.min(
            refundableQuantity(position),
            refundedQuantity + quantity,
         ),
         returnedQuantity: returnedQuantity + Math.max(0, added),
      })
      .where(eq(positionsTable.id, position.id));
}

export async function removeRefundedItems(
   tx: Tx,
   position: FactsPosition,
   quantity: number,
): Promise<void> {
   const removedQuantity = Math.min(
      position.quantity,
      position.removedQuantity + quantity,
   );

   await tx
      .update(positionsTable)
      .set({
         removedQuantity,
         // Restored items can be refunded too; then they're removed again.
         restoredQuantity: Math.min(
            position.restoredQuantity,
            position.quantity - removedQuantity,
         ),
      })
      .where(eq(positionsTable.id, position.id));
}

/**
 * What a refund does to the items: ones handed over are recorded as returned
 * (staff can lower that), the others are removed.
 */
export async function takeBackRefundedItems(
   tx: Tx,
   order: OrderFacts,
   position: FactsPosition,
   quantity: number,
): Promise<void> {
   await (isPositionHandedOver(order, position.id)
      ? returnRefundedItems(tx, position, quantity)
      : removeRefundedItems(tx, position, quantity));
}
