import { offersTable, positionsTable } from '@wae/db';
import type { ChannelOrder, Order, RecordedChannelOrder } from '@wae/contract';
import type { Tx } from '@wae/db';
import { newId } from '@wae/lib';
import { and, eq, inArray } from 'drizzle-orm';
import { saveOrderTotal } from '../../services/save-order-total';

type ChannelPosition = ChannelOrder['positions'][number];

/**
 * Ids of the offers the positions refer to, by the offers' external ids.
 * Creates unknown offers, but never changes known ones: an order's title may
 * be old.
 */
async function obtainOfferIds(
   tx: Tx,
   channelId: string,
   positions: Array<ChannelPosition>,
): Promise<Map<string, string>> {
   // A cancelled order may have no items left.
   if (!positions.length) {
      return new Map();
   }

   const externalIds = positions.map((position) => position.offerExternalId);

   await tx
      .insert(offersTable)
      .values(
         positions.map((position) => ({
            id: newId(),
            channelId,
            externalId: position.offerExternalId,
            title: position.title,
            imgSrc: position.imgSrc,
         })),
      )
      .onConflictDoNothing();

   const offers = await tx
      .select({ id: offersTable.id, externalId: offersTable.externalId })
      .from(offersTable)
      .where(
         and(
            eq(offersTable.channelId, channelId),
            inArray(offersTable.externalId, externalIds),
         ),
      );

   return new Map(offers.map((offer) => [offer.externalId, offer.id]));
}

/** What the channel has left of each of its rows. A missing row = 0. */
const quantitiesOf = (positions: RecordedChannelOrder['positions']) =>
   new Map(positions.map((p) => [p.externalId, p.quantity]));

/**
 * Copies the positions of an order that isn't recorded. Nothing is deleted:
 * what the channel no longer has is kept as removedQuantity, except what staff
 * restored. The delivery is a position too.
 */
export async function savePositions(
   tx: Tx,
   order: Pick<Order, 'id' | 'channelId'>,
   incoming: ChannelOrder,
   deliveryMethodId: string,
): Promise<void> {
   const stored = await tx
      .select()
      .from(positionsTable)
      .where(eq(positionsTable.orderId, order.id));
   const offerIds = await obtainOfferIds(
      tx,
      order.channelId,
      incoming.positions,
   );
   const left = quantitiesOf(incoming.positions);

   for (const position of stored) {
      if (
         position.kind === 'PRODUCT' &&
         position.externalId &&
         !left.has(position.externalId)
      ) {
         await tx
            .update(positionsTable)
            .set({
               sourceQuantity: 0,
               removedQuantity: position.quantity - position.restoredQuantity,
            })
            .where(eq(positionsTable.id, position.id));
      }
   }

   for (const position of incoming.positions) {
      const offerId = offerIds.get(position.offerExternalId);

      if (!offerId) {
         throw new Error(`Offer ${position.offerExternalId} was not saved.`);
      }

      const existing = stored.find((p) => p.externalId === position.externalId);
      const values = {
         offerId,
         title: position.title,
         imgSrc: position.imgSrc,
         unitPrice: position.unitPrice,
      };

      if (existing) {
         // The channel may also raise a quantity, or give removed items back.
         const quantity = Math.max(existing.quantity, position.quantity);
         const missing = quantity - position.quantity;
         const restoredQuantity = Math.min(existing.restoredQuantity, missing);

         await tx
            .update(positionsTable)
            .set({
               ...values,
               quantity,
               sourceQuantity: position.quantity,
               removedQuantity: missing - restoredQuantity,
               restoredQuantity,
            })
            .where(eq(positionsTable.id, existing.id));
      } else if (position.quantity > 0) {
         await tx.insert(positionsTable).values({
            ...values,
            id: newId(),
            orderId: order.id,
            kind: 'PRODUCT',
            externalId: position.externalId,
            quantity: position.quantity,
            sourceQuantity: position.quantity,
         });
      }
   }

   const delivery = stored.find((p) => p.kind === 'DELIVERY');
   const deliveryValues = {
      deliveryMethodId,
      title: incoming.delivery.method.name,
      unitPrice: incoming.delivery.cost,
   };

   if (delivery) {
      await tx
         .update(positionsTable)
         .set(deliveryValues)
         .where(eq(positionsTable.id, delivery.id));
   } else {
      await tx.insert(positionsTable).values({
         ...deliveryValues,
         id: newId(),
         orderId: order.id,
         kind: 'DELIVERY',
         quantity: 1,
      });
   }

   await saveOrderTotal(tx, order.id);
}

/** Stores what the channel has left of a recorded order's positions. */
export async function saveSourceQuantities(
   tx: Tx,
   orderId: string,
   positions: RecordedChannelOrder['positions'],
): Promise<void> {
   const left = quantitiesOf(positions);
   const stored = await tx
      .select()
      .from(positionsTable)
      .where(eq(positionsTable.orderId, orderId));

   for (const { id, kind, externalId } of stored) {
      if (kind === 'PRODUCT') {
         await tx
            .update(positionsTable)
            .set({
               // Without the channel's id nobody can tell what's left.
               sourceQuantity: externalId ? (left.get(externalId) ?? 0) : null,
            })
            .where(eq(positionsTable.id, id));
      }
   }
}
