import type { Channel } from '@wae/contract';
import { toSeconds } from '@wae/lib';

/** Syncing runs every few minutes, so this means that it keeps failing. */
const LATE_AFTER_MS = toSeconds('30m') * 1000;

/** Since when a connected channel is out of date. null = it isn't. */
export function notSyncedSince(
   channel: Pick<Channel, 'lastSyncedAt' | 'disabledAt' | 'createdAt'>,
   now: Date = new Date(),
): Date | null {
   const since = channel.lastSyncedAt ?? channel.createdAt;

   return channel.disabledAt === null &&
      now.getTime() - since.getTime() > LATE_AFTER_MS
      ? since
      : null;
}
