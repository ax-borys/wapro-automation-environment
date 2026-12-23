import { saveSyncCursor } from '@wae/channel';
import type { PulledOrders } from '@wae/contract';
import type { Tx } from '@wae/db';
import { db } from '@wae/db';
import { syncOffers, syncOffersInputSchema } from '@wae/offer';
import {
   ordersToTrack,
   saveChannelOrders,
   saveChannelOrdersInputSchema,
} from '@wae/order';
import * as v from 'valibot';
import type { ConnectedChannel } from './accounts';
import { connectedChannels } from './accounts';
import { oneAtATime } from './one-at-a-time';
import { pushShipping } from './push-shipping';

export type SyncResult = {
   channel: string;
   /** null = everything was pulled and saved. */
   error: string | null;
};

/** What an adapter returned is outside input, so it's checked here. */
async function savePulled(tx: Tx, channelId: string, pulled: PulledOrders) {
   await syncOffers(
      tx,
      v.parse(syncOffersInputSchema, { channelId, offers: pulled.offers }),
   );
   await saveChannelOrders(
      tx,
      v.parse(saveChannelOrdersInputSchema, { channelId, ...pulled }),
   );
}

/**
 * First tells the channel what staff changed, so that the pull already sees it.
 * Asks the channel outside any transaction, then saves all of it in one.
 */
async function syncChannel(connected: ConnectedChannel) {
   const { channel, adapter } = connected;
   const channelId = channel.id;

   await pushShipping(connected);

   const pulled = await adapter.pullNewOrders({ cursor: channel.syncCursor });
   const tracked = await adapter.trackOrders(
      await db.transaction((tx) => ordersToTrack(tx, { channelId })),
   );

   await db.transaction(async (tx) => {
      // The later copy of an order wins.
      await savePulled(tx, channelId, pulled);
      await savePulled(tx, channelId, tracked);
      await saveSyncCursor(tx, { channelId, syncCursor: pulled.nextCursor });
   });
}

async function syncAll(): Promise<Array<SyncResult>> {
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
 * Pulls orders of all connected channels. Called while it's running, e.g. by
 * the job and a click at once, it waits for that run instead of a second one.
 */
export function syncChannels(): Promise<Array<SyncResult>> {
   running ??= syncAll().finally(() => {
      running = null;
   });

   return running;
}
