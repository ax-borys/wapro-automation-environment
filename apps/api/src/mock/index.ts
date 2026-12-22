import { isAllegroMocked } from '@wae/allegro';
import {
   addMockOrder,
   changeMockOrder,
   changeMockOrderInputSchema,
   getMockOrders,
} from '@wae/allegro/mock';
import { db } from '@wae/db';
import { AppError } from '@wae/error';
import { isWaproMocked } from '@wae/wapro';
import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import { ok } from '../helpers/ok';
import { valibotJsonMiddleware } from '../helpers/valibot-middleware';
import { syncWaproProducts } from '../product/sync-wapro-products';
import { linkEverything } from './link-everything';

const onlyWhenMocked = (service: string, isMocked: boolean) =>
   createMiddleware(async (_, next) => {
      if (!isMocked) {
         throw new AppError('NOT_FOUND', `${service} isn't mocked.`);
      }

      await next();
   });

const allegroOnly = onlyWhenMocked('Allegro', isAllegroMocked);

/** What the test page uses: changes orders the way a buyer or Allegro would. */
export const mock = new Hono()
   .get('/', (c) =>
      c.json(ok({ allegro: isAllegroMocked, wapro: isWaproMocked })),
   )
   .get('/orders', allegroOnly, (c) => c.json(ok(getMockOrders())))
   .post('/orders', allegroOnly, (c) => c.json(ok(addMockOrder())))
   .post(
      '/orders/change',
      allegroOnly,
      valibotJsonMiddleware(changeMockOrderInputSchema),
      (c) => c.json(ok(changeMockOrder(c.req.valid('json')))),
   )
   // Both: the products and the offers it links have to be made up.
   .post(
      '/link-everything',
      allegroOnly,
      onlyWhenMocked('WAPRO', isWaproMocked),
      async (c) => {
         await syncWaproProducts();

         return c.json(ok(await db.transaction(linkEverything)));
      },
   );
