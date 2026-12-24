import type { Channel } from '@wae/contract';
import { toSeconds } from '@wae/lib';

/** Syncing runs every few minutes, so this means that it keeps failing. */
const LATE_AFTER_MS = toSeconds('30m') * 1000;

/**
 * Since when a connected channel is out of date. null = it isn't, or it was
 * connected a moment ago: then its orders are only on their way.
 */
export function notSyncedSince(
   {
      lastSyncedAt,
      connectedAt,
      disabledAt,
   }: Pick<Channel, 'lastSyncedAt' | 'connectedAt' | 'disabledAt'>,
   now: Date = new Date(),
): Date | null {
   const isLongAgo = (date: Date) =>
      now.getTime() - date.getTime() > LATE_AFTER_MS;
   const since = lastSyncedAt ?? connectedAt;

   return disabledAt === null && isLongAgo(since) && isLongAgo(connectedAt)
      ? since
      : null;
}
