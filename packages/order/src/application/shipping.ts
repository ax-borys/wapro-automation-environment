import { fulfillmentsTable, trackingNumbersTable } from '@wae/db';
import { CHANNEL_FULFILLMENT_STATUSES, idSchema } from '@wae/contract';
import { businessRuleViolation, invalidReference } from '@wae/error';
import {
   canChangeShipping,
   deliveryProblem,
   markingProblem,
} from '@wae/kernel';
import type { Tx } from '@wae/db';
import { eq, inArray } from 'drizzle-orm';
import * as v from 'valibot';
import { loadOrderFacts } from '../services/order-facts';
import { requestPush } from '../services/request-push';
import { settleOrder } from '../services/settle-order';

export const changeShippingStatusInputSchema = v.object({
   orderId: idSchema,
   status: v.picklist(CHANNEL_FULFILLMENT_STATUSES),
});

/** Staff set the status before shipping, and the channel has to be told. */
export async function changeShippingStatus(
   tx: Tx,
   input: v.InferOutput<typeof changeShippingStatusInputSchema>,
): Promise<Array<string>> {
   const order = await loadOrderFacts(tx, input.orderId);

   if (!order.fulfillment || !canChangeShipping(order)) {
      const status = order.fulfillment?.status ?? order.status;

      throw businessRuleViolation(
         `Order ${order.externalId} is ${status}: its shipping follows ` +
            'shipments and returns now.',
      );
   }

   if (order.fulfillment.status === input.status) {
      return [order.id];
   }

   await tx
      .update(fulfillmentsTable)
      .set({ status: input.status })
      .where(eq(fulfillmentsTable.id, order.fulfillment.id));
   await settleOrder(tx, order.id);
   await requestPush(tx, [order.id]);

   return [order.id];
}

export const markTrackingNumbersInputSchema = v.object({
   ids: v.pipe(v.array(idSchema), v.nonEmpty()),
   /** false = unmark. */
   marked: v.boolean(),
});

/**
 * Staff mark tracking numbers invalid, or valid again. Marking a shipment =
 * marking all its numbers. The channels of the changed orders have to be told.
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
            with: { order: true, positions: true },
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
      const problem = markingProblem(shipment.order, shipment.positions);

      if (problem) {
         throw businessRuleViolation(`Can't change ${number}: ${problem}.`);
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

   await requestPush(
      tx,
      changing.map((n) => n.shipment.orderId),
   );

   return orderIds;
}

export const setDeliveredInputSchema = v.object({
   orderId: idSchema,
   /** false = clear it, e.g. after a mistake. */
   delivered: v.boolean(),
});

/**
 * Staff saw the buyer get the items without a parcel, e.g. picked up in
 * person. Only while there's no valid shipment. The channel has to be told,
 * because the shipping status changes.
 */
export async function setDelivered(
   tx: Tx,
   input: v.InferOutput<typeof setDeliveredInputSchema>,
): Promise<Array<string>> {
   const order = await loadOrderFacts(tx, input.orderId);
   const { fulfillment } = order;

   if (input.delivered === Boolean(fulfillment?.deliveredAt)) {
      return [order.id];
   }

   const problem = input.delivered ? deliveryProblem(order) : null;

   if (problem) {
      throw businessRuleViolation(`Order ${order.externalId} ${problem}.`);
   }

   await tx
      .update(fulfillmentsTable)
      .set({ deliveredAt: input.delivered ? new Date() : null })
      .where(eq(fulfillmentsTable.orderId, order.id));
   await settleOrder(tx, order.id);
   await requestPush(tx, [order.id]);

   return [order.id];
}
