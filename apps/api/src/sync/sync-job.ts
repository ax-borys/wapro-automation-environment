import { toSeconds } from '@wae/lib';
import { keepRunning } from '../helpers/keep-running';
import { syncChannels } from './sync-channels';

const PAUSE_MS = toSeconds('5m') * 1000;

/**
 * Keeps orders up to date when nobody has the web app open: tracked orders
 * are followed only for a while, and changes in that time would be missed.
 */
export const startSyncJob = (): Promise<never> =>
   keepRunning(
      'Syncing',
      async () => {
         await syncChannels();
      },
      PAUSE_MS,
   );
