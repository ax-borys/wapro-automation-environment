import type { ChannelOrderFailure, PulledOrders } from '@wae/contract';
import { db } from '@wae/db';
import { syncOffers, syncOffersInputSchema } from '@wae/offer';
import { saveChannelOrders, saveChannelOrdersInputSchema } from '@wae/order';
import * as v from 'valibot';

type SaveInput = v.InferOutput<typeof saveChannelOrdersInputSchema>;

/** The database's own words, not the query with the buyer's data. */
function describe(error: unknown): string {
   if (!(error instanceof Error)) {
      return 'Unknown problem.';
   }

   return error.cause instanceof Error ? error.cause.message : error.message;
}

/**
 * Saves each order in its own transaction, so that one WAE can't save goes on
 * the failures list, with the reason, instead of blocking the others. When even
 * that fails, e.g. on a full disk, it throws, and the next sync starts over.
 * What an adapter returned is outside input, so it's checked here.
 */
export async function savePulled(
   channelId: string,
   pulled: PulledOrders,
): Promise<void> {
   const offers = v.parse(syncOffersInputSchema, {
      channelId,
      offers: pulled.offers,
   });
   const { orders, recordedOrders, failures } = v.parse(
      saveChannelOrdersInputSchema,
      { channelId, ...pulled },
   );

   await db.transaction((tx) => syncOffers(tx, offers));

   const save = (part: Partial<SaveInput>) =>
      db.transaction((tx) =>
         saveChannelOrders(tx, {
            channelId,
            orders: [],
            recordedOrders: [],
            failures: [],
            ...part,
         }),
      );

   const saveOrList = async (
      part: Partial<SaveInput>,
      { externalId, sourceUpdatedAt }: Pick<
         ChannelOrderFailure,
         'externalId' | 'sourceUpdatedAt'
      >,
   ) => {
      try {
         await save(part);
      } catch (error) {
         console.error(`Order ${externalId} couldn't be saved:`, error);
         await save({
            failures: [
               {
                  externalId,
                  sourceUpdatedAt,
                  // Listed even if it's cancelled: WAE should have saved it.
                  cancelled: false,
                  reason: `Automata couldn't save it: ${describe(error)}`,
                  recordedOrder: null,
               },
            ],
         });
      }
   };

   for (const order of orders) {
      await saveOrList({ orders: [order] }, order);
   }

   for (const order of recordedOrders) {
      await saveOrList({ recordedOrders: [order] }, order);
   }

   for (const failure of failures) {
      await saveOrList({ failures: [failure] }, failure);
   }
}
