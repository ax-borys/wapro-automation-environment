'use client';

import type { OfferSales } from '@wae/contract';
import type { Period } from '@wae/kernel';
import { BoardCell, BoardCellHeader } from '@/components/ui/board';
import { Count } from '@/components/ui/count';
import { OfferRow } from '@/components/ui/offer-row';
import { Skeleton } from '@/components/ui/skeleton';
import { useOverview, usePeriodStore } from '@/entities/overview';
import { useRows, useShown } from '@/hooks/use-rows';
import { cn } from '@/lib/utils';
import { Winner } from './winner';

const OFFERS = '/integrations/allegro/offers';
const LIMIT = 6;

const listClassName = 'mt-2 flex flex-1 flex-col';
const rowClassName =
   'flex max-h-16 min-h-10 flex-1 border-b last:border-b-0 -mx-4';

/** What sold most in the period. The first one is the winner. */
export function BestOffers({ className }: { className?: string }) {
   const { overview, isLoading } = useOverview();
   const period = usePeriodStore((s) => s.period);
   const offers = overview.offers[period].slice(0, LIMIT);
   const rowOf = useRows(
      isLoading ? null : { group: period, ids: offers.map(({ id }) => id) },
   );

   return (
      <BoardCell className={className} aria-busy={isLoading}>
         <BoardCellHeader title="Best offers" href={OFFERS}>
            sold
         </BoardCellHeader>
         {isLoading ? (
            <LoadingOffers />
         ) : (
            <Offers offers={offers} period={period} rowOf={rowOf} />
         )}
      </BoardCell>
   );
}

function Offers({
   offers: [winner, ...rest],
   period,
   rowOf,
}: {
   offers: Array<OfferSales>;
   period: Period;
   rowOf: ReturnType<typeof useRows>;
}) {
   // Only the winner shows its revenue, so another winner starts at its own.
   const shownRevenue = useShown(`${period} ${winner?.id}`);

   if (!winner) {
      return (
         <p className="mt-2 text-sm text-muted-foreground">Nothing sold yet.</p>
      );
   }

   return (
      <ol className={listClassName}>
         <li
            key={winner.id}
            className={cn('mb-1', rowOf(winner.id).className)}
         >
            <Winner
               offer={winner}
               shownUnits={rowOf(winner.id).shown}
               shownRevenue={shownRevenue}
               href={OFFERS}
            />
         </li>
         {rest.map((offer, i) => (
            <li
               key={offer.id}
               className={cn(rowClassName, rowOf(offer.id).className)}
            >
               <OfferRow offer={offer} place={i + 2} href={OFFERS}>
                  <Count
                     value={offer.units}
                     shown={rowOf(offer.id).shown}
                  />
               </OfferRow>
            </li>
         ))}
      </ol>
   );
}

const LoadingOffers = () => (
   <div className={listClassName}>
      {/* As high as the winner. */}
      <Skeleton className="mb-1 h-23.5 rounded-xl" />
      {Array.from({ length: LIMIT - 1 }, (_, i) => (
         <div key={i} className={cn(rowClassName, 'items-center gap-2.5 px-4')}>
            <Skeleton className="size-7 shrink-0" />
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="h-4 w-8" />
         </div>
      ))}
   </div>
);
