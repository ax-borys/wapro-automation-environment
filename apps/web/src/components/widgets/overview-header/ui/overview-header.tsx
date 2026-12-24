'use client';

import { ArrowsClockwiseIcon } from '@phosphor-icons/react';
import { shopDayOf } from '@wae/kernel';
import Link from 'next/link';
import { ChoosePeriod } from '@/components/features/choose-period';
import { UpdateOverview } from '@/components/features/update-overview';
import { Skeleton } from '@/components/ui/skeleton';
import { useChannelsStore } from '@/entities/channel';
import { useOverview, useUpdateFailure } from '@/entities/overview';
import { useIsMounted } from '@/hooks/use-is-mounted';
import { useNow } from '@/hooks/use-now';
import { formatAge, formatDay, formatRecent } from '@/lib/format';
import { stockNoteOf, syncNoteOf } from '../model/notes';

/** The day, how fresh everything is, and the period of the numbers. */
export function OverviewHeader() {
   const { overview, isLoading } = useOverview();
   const failure = useUpdateFailure();
   const isMounted = useIsMounted();
   const now = new Date(useNow(true, 60_000));
   const stockNote = isLoading ? null : stockNoteOf(overview, now);

   return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
         {/* The page is prerendered, and the build doesn't know the day. */}
         <h1 className="min-h-7 text-lg font-semibold tracking-tight">
            {isMounted
               ? formatDay(shopDayOf(overview.calculatedAt), 'EEEE, d MMMM')
               : null}
         </h1>
         <SyncNote now={now} hasFailed={failure !== null} />
         {stockNote ? (
            <p className="text-sm text-amber-700 dark:text-amber-400">
               {stockNote}
            </p>
         ) : null}
         {failure?.shownFrom ? (
            <div
               role="status"
               className="flex items-center gap-2 text-sm text-red-700 dark:text-red-400"
            >
               Couldn’t update, numbers from{' '}
               {formatRecent(failure.shownFrom, now)}
               <UpdateOverview size="xs" />
            </div>
         ) : null}
         <div className="ml-auto">
            <ChoosePeriod />
         </div>
      </div>
   );
}

function SyncNote({ now, hasFailed }: { now: Date; hasFailed: boolean }) {
   const channels = useChannelsStore((s) => s.channels);

   if (!channels) {
      return hasFailed ? null : <Skeleton aria-busy className="h-4 w-36" />;
   }

   const note = syncNoteOf(channels, now);

   if (note.type === 'nothing') {
      return null;
   }

   return note.type === 'synced' ? (
      <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
         <ArrowsClockwiseIcon aria-hidden className="size-4" />
         Synced {formatAge(note.at, now)} ago
      </p>
   ) : (
      <Link
         href="/integrations/allegro/configuration"
         className="rounded-sm text-sm underline underline-offset-3 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
         No shop connected
      </Link>
   );
}
