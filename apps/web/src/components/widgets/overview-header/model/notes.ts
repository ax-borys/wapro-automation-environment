import type { Channel, Overview } from '@wae/contract';
import { isStockOld, notSyncedSince } from '@wae/kernel';
import { connectedChannels } from '@/entities/channel';
import { formatRecent } from '@/lib/format';

type SyncNote =
   | { type: 'not-connected' }
   | { type: 'synced'; at: Date }
   /** Not synced yet, or a channel is late: the check about syncing says so. */
   | { type: 'nothing' };

/** How fresh the orders are: as old as those of the channel synced first. */
export function syncNoteOf(channels: Array<Channel>, now: Date): SyncNote {
   const connected = connectedChannels(channels);

   if (!connected.length) {
      return { type: 'not-connected' };
   }

   const syncedAt = connected
      .flatMap(({ lastSyncedAt }) => lastSyncedAt ?? [])
      .toSorted((a, b) => a.getTime() - b.getTime());

   return syncedAt.length &&
      !connected.some((channel) => notSyncedSince(channel, now))
      ? { type: 'synced', at: syncedAt[0] }
      : { type: 'nothing' };
}

/** null = the stock is fresh. */
export function stockNoteOf(
   {
      stockSyncedAt,
      calculatedAt,
   }: Pick<Overview, 'stockSyncedAt' | 'calculatedAt'>,
   now: Date,
): string | null {
   if (!isStockOld(stockSyncedAt, now)) {
      return null;
   }

   return stockSyncedAt
      ? `Stock from ${formatRecent(stockSyncedAt, calculatedAt)}`
      : 'Stock never copied';
}
