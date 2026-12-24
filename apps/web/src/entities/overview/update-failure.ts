import { useChannelsStore } from '@/entities/channel';
import { useWorkListStore } from '@/entities/order';
import { useOverviewStore } from './overview.store';

export type UpdateFailure = {
   error: unknown;
   /** How old the oldest part on screen is. null = one has nothing to show. */
   shownFrom: Date | null;
};

/** `partsFrom` says from when each part on screen is. null = it has nothing. */
export function updateFailureOf(
   failure: { error: unknown } | null,
   partsFrom: Array<Date | null>,
): UpdateFailure | null {
   if (!failure) {
      return null;
   }

   const known = partsFrom.filter((from) => from !== null);

   return {
      error: failure.error,
      shownFrom:
         known.length === partsFrom.length
            ? known.reduce((oldest, from) => (from < oldest ? from : oldest))
            : null,
   };
}

/** What went wrong with the last update of the home page. null = nothing. */
export function useUpdateFailure(): UpdateFailure | null {
   const failure = useOverviewStore((s) => s.failure);
   const overviewFrom = useOverviewStore(
      (s) => s.overview?.calculatedAt ?? null,
   );
   const workListFrom = useWorkListStore((s) => s.loadedAt);
   const channelsFrom = useChannelsStore((s) => s.loadedAt);

   return updateFailureOf(failure, [overviewFrom, workListFrom, channelsFrom]);
}
