import { offersTable, positionsTable } from '@wae/db';
import type { ChannelOrder, Tx } from '@wae/types';
import { and, eq, inArray, notInArray } from 'drizzle-orm';

type ChannelPosition = ChannelOrder['positions'][number];

/**
 * Ids of the offers the positions refer to, by the offers' external ids. Creates
 * unknown offers, but never changes known ones: an order's title may be old.
 */
async function obtainOfferIds(
   tx: Tx,
   channelId: string,
   positions: Array<ChannelPosition>,
): Promise<Map<string, string>> {
   await tx
      .insert(offersTable)
      .values(
         positions.map((position) => ({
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
            inArray(
               offersTable.externalId,
               positions.map((position) => position.offerExternalId),
            ),
         ),
      );

   return new Map(offers.map((offer) => [offer.externalId, offer.id]));
}

/** Makes the order's positions equal to the given ones. */
export async function savePositions(
   tx: Tx,
   order: { id: string; channelId: string },
   positions: Array<ChannelPosition>,
): Promise<void> {
   const offerIds = await obtainOfferIds(tx, order.channelId, positions);

   await tx.delete(positionsTable).where(
      and(
         eq(positionsTable.orderId, order.id),
         notInArray(
            positionsTable.externalId,
            positions.map((position) => position.externalId),
         ),
      ),
   );

   for (const { offerExternalId, externalId, ...position } of positions) {
      const offerId = offerIds.get(offerExternalId);

      if (!offerId) {
         throw new Error(`Offer ${offerExternalId} was not saved.`);
      }

      const values = { ...position, offerId };

      await tx
         .insert(positionsTable)
         .values({ ...values, externalId, orderId: order.id })
         .onConflictDoUpdate({
            target: [positionsTable.orderId, positionsTable.externalId],
            set: values,
         });
   }
}
