import 'dotenv/config';

//--- inits ---
import './config/init-db';
import './config/init-wapro-db';
import './config/init-allegro-storage';
// ----

import { serve } from '@hono/node-server';
import { app } from './app';
import { startProductsJob } from './product/products-job';
import { startSyncJob } from './sync/sync-job';

export type { ApiError, ApiResponse, AppType } from './app';

if (!process.env.API_HOST) {
   throw new Error('API_HOST environment variable is required.');
}

serve(
   {
      fetch: app.fetch,
      hostname: process.env.API_HOST,
      port: 8082,
   },
   (info) => {
      void startSyncJob();
      void startProductsJob();
      console.log(
         `Server is running on http://${process.env.API_HOST}:${info.port}`,
      );
   },
);
