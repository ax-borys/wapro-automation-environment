import { nextMoment } from '@/lib/latest';
import { changeChannelWindows, fetchChannels, syncOrders } from './api';
import {
   latestChannelList,
   latestChannels,
   useChannelsStore,
} from './channels.store';

/** Loads the channels for every page. */
export async function loadChannels(): Promise<void> {
   const askedAt = nextMoment();
   const loadedAt = new Date();
   const channels = await fetchChannels();

   // Everything on screen was asked for later, so nothing in it is news.
   if (!latestChannelList.show(askedAt)) {
      return;
   }

   useChannelsStore
      .getState()
      .setChannels(
         channels.map((channel) =>
            latestChannels.load(channel.id, channel, askedAt),
         ),
         loadedAt,
      );
}

/**
 * Pulls orders from all channels, then loads when each was synced last. Each
 * result says whether that worked. They count also when the channels can't be
 * loaded again: that error goes to `onReloadError`.
 */
export async function syncChannels(onReloadError: (error: unknown) => void) {
   const results = await syncOrders();

   await loadChannels().catch(onReloadError);

   return results;
}

/** Changes how long a channel's orders are watched. */
export async function saveChannelWindows(
   input: Parameters<typeof changeChannelWindows>[0],
): Promise<void> {
   useChannelsStore.getState().saveChannel(await changeChannelWindows(input));
}
