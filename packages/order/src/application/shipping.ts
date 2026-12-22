import { fulfillmentsTable, trackingNumbersTable } from '@wae/db';
import { CHANNEL_FULFILLMENT_STATUSES } from '@wae/contract';
import { businessRuleViolation, invalidReference } from '@wae/error';
import { isHandedOver, isValidShipment } from '@wae/kernel';
import type { Tx } from '@wae/db';
import { idSchema } from '@wae/contract';
import { eq, inArray } from 'drizzle-orm';
import * as v from 'valibot';
import { loadOrderFacts } from '../services/order-facts';
import { settleOrder } from '../services/settle-order';

export const changeShippingStatusInputSchema = v.object({
   orderId: idSchema,
   status: v.picklist(CHANNEL_FULFILLMENT_STATUSES),
});

/**
 * Staff set the status before shipping. The caller then tells the channel
 * (fulfillmentPushOf).
 */
export async function changeShippingStatus(
   tx: Tx,
   input: v.InferOutput<typeof changeShippingStatusInputSchema>,
): Promise<Array<string>> {
   const order = await loadOrderFacts(tx, input.orderId);

   if (
      !order.fulfillment ||
      order.status === 'CANCELLED' ||
      order.status === 'REFUNDED' ||
      isHandedOver(order)
   ) {
      const status = order.fulfillment?.status ?? order.status;

      throw businessRuleViolation(
         `Order ${order.externalId} is ${status}: its shipping follows ` +
            'shipments and returns now.',
      );
   }

   await tx
      .update(fulfillmentsTable)
      .set({ status: input.status })
      .where(eq(fulfillmentsTable.id, order.fulfillment.id));
   await settleOrder(tx, order.id);

   return [order.id];
}

export const markTrackingNumbersInputSchema = v.object({
   ids: v.pipe(v.array(idSchema), v.nonEmpty()),
   /** false = unmark. */
   marked: v.boolean(),
});

/**
 * Staff mark tracking numbers invalid, or valid again. Marking a shipment =
 * marking all its numbers. The caller then tells the orders' channels
 * (fulfillmentPushOf): also when nothing changed, because telling them may be
 * what failed the last time.
 */
export async function markTrackingNumbers(
   tx: Tx,
   input: v.InferOutput<typeof markTrackingNumbersInputSchema>,
): Promise<Array<string>> {
   const ids = [...new Set(input.ids)];
   const numbers = await tx.query.trackingNumbersTable.findMany({
      where: { id: { in: ids } },
      with: {
         shipment: {
            with: { order: true, positions: { with: { returns: true } } },
         },
      },
   });

   if (numbers.length !== ids.length) {
      const found = new Set(numbers.map((n) => n.id));
      const missing = ids.filter((id) => !found.has(id));

      throw invalidReference(
         `Tracking numbers don't exist: ${missing.join(', ')}.`,
      );
   }

   // Staff may also mark what the channel marked: then it stays marked.
   const changing = numbers.filter((n) =>
      input.marked ? n.markedBy !== 'STAFF' : n.markedAt !== null,
   );

   for (const { number, shipment } of changing) {
      if (shipment.order.status === 'CANCELLED') {
         throw businessRuleViolation(
            `Can't change ${number}: order ${shipment.order.externalId} ` +
               'is cancelled. Restore it first.',
         );
      }

      if (shipment.positions.some((p) => p.returns.length > 0)) {
         throw businessRuleViolation(
            `Can't change ${number}: its items have been returned.`,
         );
      }
   }

   await tx
      .update(trackingNumbersTable)
      .set(
         input.marked
            ? { markedAt: new Date(), markedBy: 'STAFF' }
            : { markedAt: null, markedBy: null },
      )
      .where(
         inArray(
            trackingNumbersTable.id,
            changing.map((n) => n.id),
         ),
      );

   const orderIds = [...new Set(numbers.map((n) => n.shipment.orderId))];

   for (const orderId of orderIds) {
      await settleOrder(tx, orderId);
   }

   return orderIds;
}

export const setDeliveredInputSchema = v.object({
   orderId: idSchema,
   /** false = clear it, e.g. after a mistake. */
   delivered: v.boolean(),
});

/**
 * Staff saw the buyer get the items without a parcel, e.g. picked up in
 * person. Only while there's no valid shipment.
 */
export async function setDelivered(
   tx: Tx,
   input: v.InferOutput<typeof setDeliveredInputSchema>,
): Promise<Array<string>> {
   const order = await loadOrderFacts(tx, input.orderId);
   const { fulfillment } = order;

   if (!fulfillment) {
      throw businessRuleViolation(`Order ${order.externalId} has no shipping.`);
   }

   if (input.delivered === (fulfillment.deliveredAt !== null)) {
      return [order.id];
   }

   if (input.delivered && order.status === 'CANCELLED') {
      throw businessRuleViolation(
         `Order ${order.externalId} is cancelled. Restore it first.`,
      );
   }

   if (input.delivered && order.shipments.some(isValidShipment)) {
      throw businessRuleViolation(
         `Order ${order.externalId} has a valid shipment. Mark it first.`,
      );
   }

   await tx
      .update(fulfillmentsTable)
      .set({ deliveredAt: input.delivered ? new Date() : null })
      .where(eq(fulfillmentsTable.id, fulfillment.id));
   await settleOrder(tx, order.id);

   return [order.id];
}
