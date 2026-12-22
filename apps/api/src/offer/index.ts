import { db } from '@wae/db';
import {
   getAllOffersWithItems,
   updateAndUnlinkItems,
   updateAndUnlinkItemsInputSchema,
} from '@wae/offer';
import { Hono } from 'hono';
import { ok } from '../helpers/ok';
import { valibotJsonMiddleware } from '../helpers/valibot-middleware';

/** Offers come from syncing the channels; staff only link their products. */
export const offer = new Hono()
   .get('/', async (c) =>
      c.json(ok(await db.transaction(getAllOffersWithItems))),
   )
   .put(
      '/items',
      valibotJsonMiddleware(updateAndUnlinkItemsInputSchema),
      async (c) =>
         c.json(
            ok(
               await db.transaction((tx) =>
                  updateAndUnlinkItems(tx, c.req.valid('json')),
               ),
            ),
         ),
   );
