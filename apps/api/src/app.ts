import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Hono } from 'hono';

import { serveStatic } from '@hono/node-server/serve-static';
import { cors } from 'hono/cors';
import type { ApplyGlobalResponse } from 'hono/client';
import { offer } from './offer';
import { receipt } from './receipt';
import { product } from './product';
import { order } from './order';
import { allegroRoutes } from './allegro';
import { codeToStatus } from '@wae/error';
import type { HandledStatusCodes } from '@wae/error';
import type { FormattedError } from './helpers/format-error';
import { formatError } from './helpers/format-error';
import { offersTable, db } from '@wae/db';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export type ApiError = FormattedError;

export type ApiResponse<T> = T extends ApiError
   ? { data: null; error: ApiError }
   : {
        data: T;
        error: null;
     };

/**
 * The HTTP app without any startup side effects (env checks, DB connections, server),
 * so tests can import it and call it with `app.request()` or `testClient()`.
 */
export const app = new Hono()
   .use(
      '*',
      cors({
         origin: [
            'http://localhost:8081',
            'http://localhost:3000',
            'https://salescenter.allegro.com',
         ],
      }),
   )
   .use(
      '/public/*',
      serveStatic({
         root: path.resolve(__dirname, '../'),
      }),
   )
   .get('/get-offers', async (c) => {
      const offers = await db.select().from(offersTable);
      return c.json(offers);
   })
   .put('/set-src-allegro', async (c) => {
      const newOffers = await db
         .update(offersTable)
         .set({ src: 'allegro' })
         .returning();

      return c.json(newOffers);
   })
   .route('/offer', offer)
   .route('/receipt', receipt)
   .route('/product', product)
   .route('/order', order)
   .route('/allegro', allegroRoutes)
   .onError((error, c) => {
      const formattedError = formatError(error);

      return c.json<ApiResponse<ApiError>>(
         {
            error: formattedError,
            data: null,
         },
         codeToStatus(formattedError.code),
      );
   });

export type AppType = ApplyGlobalResponse<
   typeof app,
   {
      [K in HandledStatusCodes | 500]: {
         json: ApiResponse<ApiError>;
      };
   }
>;
