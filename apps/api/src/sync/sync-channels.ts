import { saveSyncCursor } from '@wae/channel';
import type { Channel } from '@wae/contract';
import { db } from '@wae/db';
import { ordersToTrack } from '@wae/order';
import { inBackground } from '../helpers/in-background';
import type { ConnectedChannel } from './accounts';
import { checkCodes, connectedChannels } from './accounts';
import { oneAtATime } from './one-at-a-time';
import { pushShipping } from './push-shipping';
import { savePulled } from './save-pulled';

export type SyncResult = {
   channel: string;
   /** null = everything was pulled and saved. */
   error: string | null;
};

/**
 * First tells the channel what staff changed, so that the pull already sees it.
 * The cursor moves last: if saving stops halfway, the next sync pulls the same
 * orders again, and saving is safe to repeat. The same when the channel left
 * orders out.
 */
async function syncChannel(connected: ConnectedChannel) {
   const { channel, adapter } = connected;
   const channelId = channel.id;

   await pushShipping(connected);

   const pulled = await adapter.pullNewOrders({ cursor: channel.syncCursor });
   const tracked = await adapter.trackOrders(
      await db.transaction((tx) => ordersToTrack(tx, { channelId })),
   );

   // The later copy of an order wins.
   await savePulled(channelId, pulled);
   await savePulled(channelId, tracked);

   const leftOut = pulled.leftOut ?? tracked.leftOut;

   if (leftOut) {
      throw new Error(leftOut);
   }

   await db.transaction((tx) =>
      saveSyncCursor(tx, { channelId, syncCursor: pulled.nextCursor }),
   );
}

/**
 * Syncs a shop that was just connected, without making staff wait. Also when it
 * is being synced already, afterwards: that sync may not have the new tokens.
 */
export function syncInBackground({ id, name }: Channel): void {
   inBackground(`Syncing ${name}`, () =>
      oneAtATime(id, async () => {
         // Only now: the sync before it moved the cursor.
         const connected = (await connectedChannels()).find(
            ({ channel }) => channel.id === id,
         );

         if (connected) {
            await syncChannel(connected);
         }
      }),
   );
}

async function syncAll(): Promise<Array<SyncResult>> {
   // First, so that the shops it connects are synced as well.
   await checkCodes();

   const channels = await connectedChannels();

   // One channel's problem doesn't stop the others.
   return Promise.all(
      channels.map(async (connected) => {
         const result = { channel: connected.channel.name, error: null };

         try {
            await oneAtATime(connected.channel.id, () =>
               syncChannel(connected),
            );
            return result;
         } catch (error) {
            console.error(`Syncing ${result.channel} failed:`, error);

            return {
               ...result,
               error:
                  error instanceof Error ? error.message : 'Unknown problem.',
            };
         }
      }),
   );
}

let running: Promise<Array<SyncResult>> | null = null;

/**
 * Checks the waiting codes, then pulls orders of all connected channels. Called
 * while it's running, e.g. by the job and a click at once, it waits for that run
 * instead of a second one.
 */
export function syncChannels(): Promise<Array<SyncResult>> {
   running ??= syncAll().finally(() => {
      running = null;
   });

   return running;
}
