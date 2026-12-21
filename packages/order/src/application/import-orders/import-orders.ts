import { importFailuresTable, ordersTable } from '@wae/db';
import type { ChannelOrder, Order, Tx } from '@wae/types';
import { and, eq, inArray } from 'drizzle-orm';
import { cancelOrders } from '../move-orders';
import { fingerprint } from './fingerprint';
import type { ParsedOrders } from './parse-channel-orders';
import { createContact, updateContact } from '../../services/save-contact';
import { saveFulfillment } from './save-fulfillment';
import { savePayments } from './save-payments';
import { savePositions } from './save-positions';
import { canMoveOrder } from '@wae/kernel';

const orderValues = (order: ChannelOrder) => ({
   paymentType: order.paymentType,
   buyerExternalId: order.buyer.externalId,
   total: order.total,
   deliveryCost: order.delivery.cost,
   buyerNote: order.buyerNote,
   sellerNote: order.sellerNote,
   placedAt: order.placedAt,
});

async function createOrder(
   tx: Tx,
   channelId: string,
   incoming: ChannelOrder,
): Promise<void> {
   const [order] = await tx
      .insert(ordersTable)
      .values({
         ...orderValues(incoming),
         channelId,
         externalId: incoming.externalId,
         requiredDocumentType: incoming.requiredDocumentType,
         buyerId: await createContact(tx, incoming.buyer),
         sourceUpdatedAt: incoming.sourceUpdatedAt,
         sourceFingerprint: fingerprint(incoming),
         sourceCancelledAt: incoming.cancelledAt,
      })
      .returning();

   await savePositions(tx, order, incoming.positions);
   await savePayments(tx, order.id, incoming.payments);
   await saveFulfillment(tx, order, incoming);

   if (incoming.cancelledAt) {
      await cancelOrders(tx, [order.id]);
   }
}

async function updateOrder(
   tx: Tx,
   stored: Order,
   incoming: ChannelOrder,
): Promise<void> {
   // Older than what we have, e.g. the same order twice in one pull.
   if (incoming.sourceUpdatedAt < stored.sourceUpdatedAt) {
      return;
   }

   const sourceFingerprint = fingerprint(incoming);
   const isRecorded = stored.status === 'RECORDED';
   const isChanged = sourceFingerprint !== stored.sourceFingerprint;
   // Only the first report counts: staff may have restored the order since.
   const isNewlyCancelled =
      incoming.cancelledAt !== null && stored.sourceCancelledAt === null;

   let { attentionReason } = stored;

   if (isRecorded && isNewlyCancelled) {
      attentionReason = 'CANCELLED_AFTER_RECORDING';
   } else if (isRecorded && isChanged) {
      attentionReason ??= 'CHANGED_AFTER_RECORDING';
   }

   await tx
      .update(ordersTable)
      .set({
         // A recorded order stays as it was on its document.
         ...(!isRecorded && orderValues(incoming)),
         ...(!isRecorded &&
            !stored.documentTypeSetByStaff && {
               requiredDocumentType: incoming.requiredDocumentType,
            }),
         ...(isNewlyCancelled && { sourceCancelledAt: incoming.cancelledAt }),
         attentionReason,
         sourceUpdatedAt: incoming.sourceUpdatedAt,
         sourceFingerprint,
      })
      .where(eq(ordersTable.id, stored.id));

   if (!isRecorded && isChanged) {
      await updateContact(tx, stored.buyerId, incoming.buyer);
      await savePositions(tx, stored, incoming.positions);
   }

   await savePayments(tx, stored.id, incoming.payments);
   await saveFulfillment(tx, stored, incoming);

   if (canMoveOrder(stored, 'cancel') && isNewlyCancelled) {
      await cancelOrders(tx, [stored.id]);
   }
}

/**
 * Saves a channel's orders: the only way orders get into the database. Takes the
 * result of parseChannelOrders(). Safe to repeat with the same orders.
 */
export async function importOrders(
   tx: Tx,
   input: {
      channelId: string;
   } & ParsedOrders,
): Promise<void> {
   const { channelId, orders, failures } = input;

   for (const incoming of orders) {
      const [stored] = await tx
         .select()
         .from(ordersTable)
         .where(
            and(
               eq(ordersTable.channelId, channelId),
               eq(ordersTable.externalId, incoming.externalId),
            ),
         );

      if (stored) {
         await updateOrder(tx, stored, incoming);
      } else {
         await createOrder(tx, channelId, incoming);
      }
   }

   // These work now.
   await tx.delete(importFailuresTable).where(
      and(
         eq(importFailuresTable.channelId, channelId),
         inArray(
            importFailuresTable.externalId,
            orders.map((order) => order.externalId),
         ),
      ),
   );

   for (const { externalId, reason } of failures) {
      await tx
         .insert(importFailuresTable)
         .values({ channelId, externalId, reason })
         .onConflictDoUpdate({
            target: [
               importFailuresTable.channelId,
               importFailuresTable.externalId,
            ],
            set: { reason },
         });
   }
}
