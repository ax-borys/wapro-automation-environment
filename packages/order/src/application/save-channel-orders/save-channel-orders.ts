import { channelsTable, ordersTable } from '@wae/db';
import { invalidReference } from '@wae/error';
import type {
   Channel,
   ChannelOrder,
   ChannelOrderFailure,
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
import {
   applyChannelCancellation,
   endChannelCancellation,
} from './channel-cancellation';
import {
   clearFailure,
   forgetFailure,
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
 * Only removals, cancellation, shipping and parcels: all that counts once WAE's
 * copy is final (see isCopyFinal()), or while the rest fails the checks.
 */
async function saveRecordedOrder(
   tx: Tx,
   stored: Order,
   incoming: RecordedChannelOrder,
): Promise<void> {
   await endChannelCancellation(tx, stored.id, incoming);
   await tx
      .update(ordersTable)
      .set({ sourceUpdatedAt: incoming.sourceUpdatedAt })
      .where(eq(ordersTable.id, stored.id));
   await saveSourceQuantities(tx, stored.id, incoming.positions);
   await saveShipments(tx, stored.id, incoming);
   await applyChannelCancellation(tx, stored.id, incoming);

   // Until it's recorded, the failure says whether our copy is good enough.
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

/** A dismissed failure counts only until the order changes on the channel. */
async function isStillFinal(
   tx: Tx,
   stored: Order,
   { sourceUpdatedAt }: ChannelOrderFailure,
): Promise<boolean> {
   const { importFailure } = await loadOrderFacts(tx, stored.id);

   return (
      isRecorded(stored.status) ||
      Boolean(
         importFailure?.dismissedAt &&
            sourceUpdatedAt <= importFailure.dismissedAt,
      )
   );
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
      await endChannelCancellation(tx, stored.id, incoming);
      await updateOrder(tx, stored, incoming);
   }

   const order = stored ?? (await createOrder(tx, channel.id, incoming));

   await saveShipments(tx, order.id, incoming);
   await clearFailure(tx, channel.id, incoming.externalId);
   await applyChannelCancellation(tx, order.id, incoming);
   await saveChannelStatus(
      tx,
      await loadOrderFacts(tx, order.id),
      incoming.fulfillmentStatus,
   );
   await settleOrder(tx, order.id);
}

/**
 * Saves what the channel's pulls returned: the only way orders get into the
 * database. Save the later pull last: the later copy of an order wins. Safe to
 * repeat.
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

      // Staff have to see a cancellation or a parcel, whatever else fails.
      if (stored && failure.recordedOrder) {
         const isFinal = await isStillFinal(tx, stored, failure);

         await saveRecordedOrder(tx, stored, failure.recordedOrder);

         // Our copy is final, so what fails doesn't matter.
         if (isFinal) {
            continue;
         }
      }

      // Usually the buyer never got to choosing a delivery.
      if (!stored && failure.cancelled) {
         await forgetFailure(tx, channelId, failure.externalId);
         continue;
      }

      await saveFailure(tx, channel, failure, stored);
   }
}
