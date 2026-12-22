import { Hono } from 'hono';
import type { GetAllOffersWithItemsOutput } from '@wae/offer';
import {
   createOffer,
   createOfferInputSchema,
   getAllOffers,
   getAllOffersWithItems,
   updateAndUnlinkItems,
   updateAndUnlinkItemsInputSchema,
} from '@wae/offer';
import type { ApiResponse, Item, Offer } from '@wae/contract';
import { valibotJsonMiddleware } from '../helpers/valibot-middleware';

import * as allegro from '@wae/allegro';
import { db, offersTable } from '@wae/db';
import { eq } from 'drizzle-orm';

export const offer = new Hono()
   .post('/', valibotJsonMiddleware(createOfferInputSchema), async (c) => {
      const offer = c.req.valid('json');

      const result = await db.transaction(
         async (tx) => await createOffer(tx, offer),
      );

      return c.json<ApiResponse<Offer>>({
         data: result,
         error: null,
      });
   })
   .get('/', async (c) => {
      const offers = await db.transaction((tx) => getAllOffers(tx));

      return c.json<ApiResponse<Array<Offer>>>({
         data: offers,
         error: null,
      });
   })
   .get('/include/items', async (c) => {
      const offers = await db.transaction((tx) => getAllOffersWithItems(tx));

      return c.json<ApiResponse<GetAllOffersWithItemsOutput>>({
         data: offers,
         error: null,
      });
   })
   .post(
      '/update-and-unlink-items-v2',
      valibotJsonMiddleware(updateAndUnlinkItemsInputSchema),
      async (c) => {
         const itemsInput = c.req.valid('json');

         const updatedItems = await db.transaction(
            async (tx) => await updateAndUnlinkItems(tx, itemsInput),
         );

         return c.json<ApiResponse<Array<Item>>>(
            {
               data: updatedItems,
               error: null,
            },
            200,
         );
      },
   )
   .get('/normalize-images', async (c) => {
      const data = await convertImgSrcToS128b();

      return c.json<ApiResponse<typeof data>>({ data, error: null });
   });

/**
 * Switches stored Allegro image links to the 128px version. Only offers whose link
 * changes are written; returns those offers.
 */
export async function convertImgSrcToS128b(): Promise<Array<Offer>> {
   const offers = await db.transaction((tx) => getAllOffers(tx));

   const changed = offers
      .map((offer) => ({
         id: offer.id,
         imgSrc: allegro.originalImgSrcTos128b(offer.imgSrc),
         previous: offer.imgSrc,
      }))
      .filter(({ imgSrc, previous }) => imgSrc !== previous);

   if (!changed.length) {
      return [];
   }

   return db.transaction(async (tx) => {
      const updated: Array<Offer> = [];

      for (const { id, imgSrc } of changed) {
         const [offer] = await tx
            .update(offersTable)
            .set({ imgSrc })
            .where(eq(offersTable.id, id))
            .returning();

         updated.push(offer);
      }

      return updated;
   });
}
