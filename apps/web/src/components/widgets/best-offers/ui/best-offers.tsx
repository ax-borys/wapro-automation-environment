'use client';

import { BoardCell, BoardCellHeader } from '@/components/ui/board';
import { OfferRow } from '@/components/ui/offer-row';
import { useOverview, usePeriodStore } from '@/entities/overview';
import { Winner } from './winner';

const OFFERS = '/integrations/allegro/offers';
const LIMIT = 6;

/** What sold most in the period. The first one is the winner. */
export function BestOffers({ className }: { className?: string }) {
   const { offers } = useOverview();
   const period = usePeriodStore((s) => s.period);
   const [winner, ...rest] = offers[period]
      .filter(({ units }) => units > 0)
      .slice(0, LIMIT);

   return (
      <BoardCell className={className}>
         <BoardCellHeader title="Best offers" href={OFFERS}>
            sold
         </BoardCellHeader>
         {winner ? (
            <ol className="mt-2 flex flex-1 flex-col">
               <li className="mb-1">
                  <Winner offer={winner} href={OFFERS} />
               </li>
               {rest.map((offer, i) => (
                  <li
                     key={offer.id}
                     className="flex max-h-16 min-h-10 flex-1 border-b last:border-b-0 -mx-4"
                  >
                     <OfferRow offer={offer} place={i + 2} href={OFFERS} />
                  </li>
               ))}
            </ol>
         ) : (
            <p className="mt-2 text-sm text-muted-foreground">
               Nothing sold yet.
            </p>
         )}
      </BoardCell>
   );
}
