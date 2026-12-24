import path from 'node:path';

import { Hono } from 'hono';

import { serveStatic } from '@hono/node-server/serve-static';
import { cors } from 'hono/cors';
import type { ApplyGlobalResponse } from 'hono/client';
import { offer } from './offer';
import { channel } from './channel';
import { mock } from './mock';
import { product } from './product';
import { order } from './order';
import { overview } from './overview';
import { allegroRoutes } from './allegro';
import { codeToStatus } from '@wae/error';
import type { HandledStatusCodes } from '@wae/error';
import type { FormattedError } from './helpers/format-error';
import { formatError } from './helpers/format-error';

const __dirname = import.meta.dirname;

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
         origin: ['http://localhost:8081', 'http://localhost:3000'],
      }),
   )
   .use(
      '/public/*',
      serveStatic({
         root: path.resolve(__dirname, '../'),
      }),
   )
   .route('/offer', offer)
   .route('/product', product)
   .route('/order', order)
   .route('/overview', overview)
   .route('/channel', channel)
   .route('/mock', mock)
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
