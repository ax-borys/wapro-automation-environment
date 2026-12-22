import {
   changeChannelWindows,
   changeChannelWindowsInputSchema,
   getChannels,
   getDeliveryMethods,
   mapDeliveryMethod,
   mapDeliveryMethodInputSchema,
} from '@wae/channel';
import { db } from '@wae/db';
import { Hono } from 'hono';
import { ok } from '../helpers/ok';
import { valibotJsonMiddleware } from '../helpers/valibot-middleware';

export const channel = new Hono()
   .get('/', async (c) => c.json(ok(await db.transaction(getChannels))))
   .put(
      '/windows',
      valibotJsonMiddleware(changeChannelWindowsInputSchema),
      async (c) =>
         c.json(
            ok(
               await db.transaction((tx) =>
                  changeChannelWindows(tx, c.req.valid('json')),
               ),
            ),
         ),
   )
   .get('/delivery-methods', async (c) =>
      c.json(ok(await db.transaction(getDeliveryMethods))),
   )
   .put(
      '/delivery-methods',
      valibotJsonMiddleware(mapDeliveryMethodInputSchema),
      async (c) =>
         c.json(
            ok(
               await db.transaction((tx) =>
                  mapDeliveryMethod(tx, c.req.valid('json')),
               ),
            ),
         ),
   );
