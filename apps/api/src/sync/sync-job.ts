import { toSeconds } from '@wae/lib';
import { syncChannels } from './sync-channels';

const PAUSE_MS = toSeconds('5m') * 1000;

/**
 * Keeps orders up to date when nobody has the web app open: tracked orders
 * are followed only for a while, and changes in that time would be missed.
 */
export async function startSyncJob(): Promise<never> {
   for (;;) {
      await syncChannels().catch((error: unknown) => {
         console.error('Syncing failed:', error);
      });
      await new Promise((resolve) => {
         setTimeout(resolve, PAUSE_MS);
      });
   }
}
