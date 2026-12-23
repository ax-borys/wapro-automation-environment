'use client';

import { ArrowsClockwiseIcon } from '@phosphor-icons/react';
import { notSyncedSince } from '@wae/kernel';
import { format } from 'date-fns';
import { ChoosePeriod } from '@/components/features/choose-period';
import type { Overview } from '@/entities/overview';
import { useOverview } from '@/entities/overview';
import { formatAge } from '@/lib/format';

/** The day, how fresh the orders are, and the period of the numbers. */
export function OverviewHeader() {
   const { at, channels } = useOverview();
   const syncedAt = oldestSync(channels, at);

   return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
         <h1 className="text-lg font-semibold tracking-tight">
            {format(at, 'EEEE, d MMMM')}
         </h1>
         {syncedAt ? (
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
               <ArrowsClockwiseIcon aria-hidden className="size-4" />
               Synced {formatAge(syncedAt, at)} ago
            </p>
         ) : null}
         <div className="ml-auto">
            <ChoosePeriod />
         </div>
      </div>
   );
}

/** null when a channel is late: the block about syncing says that. */
function oldestSync(channels: Overview['channels'], at: Date): Date | null {
   if (channels.some((channel) => notSyncedSince(channel, at))) {
      return null;
   }

   return channels
      .filter(({ disabledAt }) => disabledAt === null)
      .reduce<Date | null>(
         (oldest, { lastSyncedAt }) =>
            lastSyncedAt && (!oldest || lastSyncedAt < oldest)
               ? lastSyncedAt
               : oldest,
         null,
      );
}
