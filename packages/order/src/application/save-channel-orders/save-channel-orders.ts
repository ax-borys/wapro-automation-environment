import { channelsTable, ordersTable } from '@wae/db';
import { invalidReference } from '@wae/error';
import type {
   Channel,
   ChannelOrder,
   Order,
   RecordedChannelOrder,
} from '@wae/contract';
import type { Tx } from '@wae/db';
import { idSchema, parsedOrdersSchema } from '@wae/contract';
import * as v from 'valibot';
import { newId } from '@wae/lib';
import { and, eq } from 'drizzle-orm';
import { isCopyFinal, isHandedOver, isRecorded } from '@wae/kernel';
import { loadOrderFacts } from '../../services/order-facts';
import { createContact, updateContact } from '../../services/save-contact';
import { settleOrder } from '../../services/settle-order';
import { applyChannelCancellation } from './channel-cancellation';
import {
   clearFailure,
   forgetFailure,
   moveTrackedDate,
   saveFailure,
} from './save-failure';
import {
   createFulfillment,
   saveChannelStatus,
   saveDeliveryMethod,
   updateFulfillment,
} from './save-fulfillment';
import { savePayments } from './save-payments';
import { savePositions, saveSourceQuantities } from './save-positions';
import { saveShipments } from './save-shipments';

/**
 * Adapters are outside the core: the API checks what they return with this
 * before saving it, even though adapters check it themselves.
 */
export const saveChannelOrdersInputSchema = v.object({
   channelId: idSchema,
   ...parsedOrdersSchema.entries,
});

export type SaveChannelOrdersInput = v.InferOutput<
   typeof saveChannelOrdersInputSchema
>;

const orderValues = (order: ChannelOrder) => ({
   paymentType: order.paymentType,
   buyerExternalId: order.buyer.externalId,
   total: order.total,
   buyerNote: order.buyerNote,
   sellerNote: order.sellerNote,
   sourceUpdatedAt: order.sourceUpdatedAt,
});

async function findOrder(
   tx: Tx,
   channelId: string,
   externalId: string,
): Promise<Order | undefined> {
   const [order] = await tx
      .select()
      .from(ordersTable)
      .where(
         and(
            eq(ordersTable.channelId, channelId),
            eq(ordersTable.externalId, externalId),
         ),
      );

   return order;
}

async function createOrder(
   tx: Tx,
   channelId: string,
   incoming: ChannelOrder,
): Promise<Order> {
   const [order] = await tx
      .insert(ordersTable)
      .values({
         id: newId(),
         ...orderValues(incoming),
         placedAt: incoming.placedAt,
         channelId,
         externalId: incoming.externalId,
         requiredDocumentType: incoming.requiredDocumentType,
         buyerId: await createContact(tx, incoming.buyer),
      })
      .returning();
   const deliveryMethodId = await saveDeliveryMethod(
      tx,
      channelId,
      incoming.delivery.method,
   );

   await savePositions(tx, order, incoming, deliveryMethodId);
   await savePayments(tx, order.id, incoming.payments);
   await createFulfillment(tx, order.id, incoming, deliveryMethodId);

   return order;
}

/** Copies the order data of an order that isn't recorded. */
async function updateOrder(
   tx: Tx,
   stored: Order,
   incoming: ChannelOrder,
): Promise<void> {
   const before = await loadOrderFacts(tx, stored.id);

   await tx
      .update(ordersTable)
      .set({
         ...orderValues(incoming),
         ...(!stored.documentTypeSetByStaff && {
            requiredDocumentType: incoming.requiredDocumentType,
         }),
      })
      .where(eq(ordersTable.id, stored.id));

   const deliveryMethodId = await saveDeliveryMethod(
      tx,
      stored.channelId,
      incoming.delivery.method,
   );

   await savePositions(tx, stored, incoming, deliveryMethodId);
   await savePayments(tx, stored.id, incoming.payments);

   // Who gets the items is fixed once they're on their way.
   if (before.fulfillment && !isHandedOver(before)) {
      await updateContact(tx, stored.buyerId, incoming.buyer);
      await updateFulfillment(
         tx,
         before.fulfillment,
         incoming,
         deliveryMethodId,
      );
   }
}

/**
 * Once WAE's copy is final (see isCopyFinal()), only removals, cancellation,
 * shipping and parcels count.
 */
async function saveRecordedOrder(
   tx: Tx,
   stored: Order,
   incoming: RecordedChannelOrder,
): Promise<void> {
   await tx
      .update(ordersTable)
      .set({ sourceUpdatedAt: incoming.sourceUpdatedAt })
      .where(eq(ordersTable.id, stored.id));
   await saveSourceQuantities(tx, stored.id, incoming.positions);
   await saveShipments(tx, stored, incoming.shipments);
   await applyChannelCancellation(
      tx,
      await loadOrderFacts(tx, stored.id),
      incoming,
   );

   // Until it's recorded, the dismissed failure says that our copy is final.
   if (isRecorded(stored.status)) {
      await clearFailure(tx, stored.channelId, stored.externalId);
   }

   await saveChannelStatus(
      tx,
      await loadOrderFacts(tx, stored.id),
      incoming.fulfillmentStatus,
   );
   await settleOrder(tx, stored.id);
}

async function saveOrder(
   tx: Tx,
   channel: Channel,
   incoming: ChannelOrder,
): Promise<void> {
   const stored = await findOrder(tx, channel.id, incoming.externalId);

   // Older data comes e.g. from a slower pull.
   if (stored && incoming.sourceUpdatedAt < stored.sourceUpdatedAt) {
      return;
   }

   if (stored && isRecorded(stored.status)) {
      await saveRecordedOrder(tx, stored, incoming);
      return;
   }

   // The buyer removed everything before WAE ever saw the order.
   if (!stored && incoming.positions.every((p) => p.quantity === 0)) {
      await forgetFailure(tx, channel.id, incoming.externalId);
      return;
   }

   if (stored) {
      await updateOrder(tx, stored, incoming);
   }

   const order = stored ?? (await createOrder(tx, channel.id, incoming));

   await saveShipments(tx, order, incoming.shipments);
   await clearFailure(tx, channel.id, incoming.externalId);
   await applyChannelCancellation(
      tx,
      await loadOrderFacts(tx, order.id),
      incoming,
   );
   await saveChannelStatus(
      tx,
      await loadOrderFacts(tx, order.id),
      incoming.fulfillmentStatus,
   );
   await settleOrder(tx, order.id);
}

/**
 * Saves what the channel's pulls returned: the only way orders get into the
 * database. Run both pulls of a job in one transaction, the later one last:
 * the later copy of an order wins. Safe to repeat.
 */
export async function saveChannelOrders(
   tx: Tx,
   input: SaveChannelOrdersInput,
): Promise<void> {
   const { channelId, orders, recordedOrders, failures } = input;
   const [channel] = await tx
      .select()
      .from(channelsTable)
      .where(eq(channelsTable.id, channelId));

   if (!channel) {
      throw invalidReference(`There is no channel with such id: #${channelId}`);
   }

   for (const incoming of orders) {
      await saveOrder(tx, channel, incoming);
   }

   for (const incoming of recordedOrders) {
      const stored = await findOrder(tx, channelId, incoming.externalId);

      if (
         stored &&
         isCopyFinal(await loadOrderFacts(tx, stored.id)) &&
         incoming.sourceUpdatedAt >= stored.sourceUpdatedAt
      ) {
         await saveRecordedOrder(tx, stored, incoming);
      }
   }

   for (const failure of failures) {
      const stored = await findOrder(tx, channelId, failure.externalId);

      // Older failures come e.g. from a slower pull.
      if (stored && failure.sourceUpdatedAt < stored.sourceUpdatedAt) {
         continue;
      }

      // A recorded order's data is frozen, so its full check doesn't matter.
      // The next trackOrders brings the rest with the lighter check.
      if (stored && isRecorded(stored.status)) {
         await settleOrder(tx, stored.id);
         await moveTrackedDate(tx, channelId, failure);
         continue;
      }

      // Usually the buyer never got to choosing a delivery.
      if (!stored && failure.cancelled) {
         await forgetFailure(tx, channelId, failure.externalId);
         continue;
      }

      await saveFailure(tx, channel, failure, stored);
   }
}
