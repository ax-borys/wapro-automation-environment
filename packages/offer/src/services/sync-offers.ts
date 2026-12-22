import { offersTable } from '@wae/db';
import { compareOffer } from '@wae/kernel';
import { newId, uniqueBy } from '@wae/lib';
import type { Offer } from '@wae/contract';
import { channelOfferSchema, idSchema } from '@wae/contract';
import type { Tx } from '@wae/db';
import { and, eq, inArray } from 'drizzle-orm';
import * as v from 'valibot';
import { createOffer } from './create-offer';
import { updateAndUnlinkItems } from './update-and-unlink-items';

export const syncOffersInputSchema = v.object({
   channelId: idSchema,
   offers: v.array(channelOfferSchema),
});

export type SyncOffersInput = v.InferOutput<typeof syncOffersInputSchema>;

/**
 * Creates a channel's unknown offers and updates the changed ones. A new title
 * or image may mean another product, so a changed offer loses its products.
 * When an offer is given twice, the last one counts. Returns the offers it
 * created or updated.
 */
export async function syncOffers(
   tx: Tx,
   { channelId, offers }: SyncOffersInput,
): Promise<Array<Offer>> {
   if (!offers.length) {
      return [];
   }

   const storedOffers = await tx
      .select()
      .from(offersTable)
      .where(
         and(
            eq(offersTable.channelId, channelId),
            inArray(
               offersTable.externalId,
               offers.map((offer) => offer.externalId),
            ),
         ),
      );
   const storedByExternalId = new Map(
      storedOffers.map((offer) => [offer.externalId, offer]),
   );
   const changedOffers: Array<Offer> = [];

   const uniqueOffers = uniqueBy(offers, (offer) => offer.externalId);

   for (const { externalId, title, imgSrc } of uniqueOffers) {
      const stored = storedByExternalId.get(externalId);

      if (!stored) {
         changedOffers.push(
            await createOffer(tx, {
               id: newId(),
               channelId,
               externalId,
               title,
               imgSrc,
            }),
         );
         continue;
      }

      const current = { title, imgSrc: imgSrc ?? stored.imgSrc };

      if (compareOffer(current, stored)) {
         continue;
      }

      const [updated] = await tx
         .update(offersTable)
         .set(current)
         .where(eq(offersTable.id, stored.id))
         .returning();

      // A first image doesn't say that the product is another one.
      if (title !== stored.title || stored.imgSrc !== null) {
         await updateAndUnlinkItems(tx, { offerId: updated.id, items: [] });
      }

      changedOffers.push(updated);
   }

   return changedOffers;
}
