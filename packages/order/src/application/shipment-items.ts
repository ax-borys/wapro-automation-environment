import { shipmentPositionsTable } from '@wae/db';
import { idSchema } from '@wae/contract';
import { businessRuleViolation, invalidReference } from '@wae/error';
import { isUnique, newId } from '@wae/lib';
import { itemsOf, parcelProblem, leftQuantity } from '@wae/kernel';
import type { Tx } from '@wae/db';
import * as v from 'valibot';
import { loadOrderFacts } from '../services/order-facts';
import { requestPush } from '../services/request-push';
import { settleOrder } from '../services/settle-order';

export const setShipmentItemsInputSchema = v.object({
   shipmentId: idSchema,
   items: v.pipe(
      v.array(
         v.object({
            positionId: idSchema,
            /** How many the shipment holds in total. 0 = none. */
            quantity: v.pipe(v.number(), v.integer(), v.minValue(0)),
         }),
      ),
      v.nonEmpty(),
      v.check(
         (items) => isUnique(items.map(({ positionId }) => positionId)),
         'Each item can be sent once.',
      ),
   ),
});

/**
 * Staff correct what a parcel holds; positions they don't send stay as they
 * are. The channel never overwrites it, but has to be told when that changes
 * the shipping status, e.g. when nothing is sent anymore. Several parcels can
 * hold the same items, e.g. when the first one had a wrong address.
 */
export async function setShipmentItems(
   tx: Tx,
   { shipmentId, items }: v.InferOutput<typeof setShipmentItemsInputSchema>,
): Promise<Array<string>> {
   const stored = await tx.query.shipmentsTable.findFirst({
      where: { id: shipmentId },
   });

   if (!stored) {
      throw invalidReference(
         `There is no shipment with such id: #${shipmentId}`,
      );
   }

   const order = await loadOrderFacts(tx, stored.orderId);
   const shipment = order.shipments.find((s) => s.id === shipmentId);
   const held = new Map(
      (shipment ? itemsOf(order, shipment) : []).map((item) => [
         item.position.id,
         item.quantity,
      ]),
   );
   const changes = items.filter(({ positionId, quantity }) => {
      const now = held.has(positionId) ? held.get(positionId) : 0;

      return now !== quantity;
   });

   if (!changes.length) {
      return [order.id];
   }

   const problem = parcelProblem(order);

   if (problem) {
      throw businessRuleViolation(`Can't change this parcel: ${problem}.`);
   }

   for (const { positionId, quantity } of changes) {
      const position = order.positions.find((p) => p.id === positionId);

      if (position?.kind !== 'PRODUCT') {
         throw businessRuleViolation('A parcel holds only items of its order.');
      }

      if (position.returnedQuantity > 0) {
         throw businessRuleViolation(
            `${position.title} came back. Undo its return first.`,
         );
      }

      const most = leftQuantity(position);

      if (quantity > most) {
         throw businessRuleViolation(
            `The order has only ${most} of ${position.title}.`,
         );
      }

      const item = shipment?.items.find((i) => i.positionId === positionId);
      const channelQuantity = item ? item.channelQuantity : 0;
      const staffQuantity = quantity === channelQuantity ? null : quantity;

      await tx
         .insert(shipmentPositionsTable)
         .values({
            id: newId(),
            shipmentId,
            positionId,
            channelQuantity,
            staffQuantity,
         })
         .onConflictDoUpdate({
            target: [
               shipmentPositionsTable.shipmentId,
               shipmentPositionsTable.positionId,
            ],
            set: { staffQuantity },
         });
   }

   await settleOrder(tx, order.id);

   const { fulfillment } = await loadOrderFacts(tx, order.id);

   if (fulfillment?.status !== order.fulfillment?.status) {
      await requestPush(tx, [order.id]);
   }

   return [order.id];
}
