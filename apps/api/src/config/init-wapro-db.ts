import { requiredEnv } from '@wae/lib';
import { initWaproDb, isWaproMocked } from '@wae/wapro';

// The mock needs no database.
if (!isWaproMocked) {
   await initWaproDb({
      server: requiredEnv('DB_HOST'),
      user: requiredEnv('DB_USER'),
      password: requiredEnv('DB_PASSWORD'),
      database: requiredEnv('DB_NAME'),
   });
}
