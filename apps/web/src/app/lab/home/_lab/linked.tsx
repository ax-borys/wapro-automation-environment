'use client';

// The fourth round: pointing at a block, a stop or a number changes the part
// next to it. A click still goes to the page where the work is done.
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import type { HomeData, Period } from './demo-home';
import { TASK_KINDS, bestOffers } from './demo-home';
import { DoneToday, OfferPicture, StockNote } from './parts';
import type { Pointing } from './sheet';
import {
   Cell,
   FactCells,
   HeatCell,
   LeaveCell,
   MonthsCell,
   Names,
   NamesCell,
   OffersCell,
   OfferTrend,
   Runners,
   checksOf,
   factsOf,
} from './sheet';
import { Go, plural, roughMoney } from './shared';

/** Long enough to cross a block without choosing it. */
const DELAY = 70;

export function usePointing(first: string | null = null) {
   const [id, setId] = useState(first);
   const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
   const leave = () => clearTimeout(timer.current);

   useEffect(() => () => clearTimeout(timer.current), []);

   return {
      id,
      leave,
      point: (next: string) => {
         leave();
         timer.current = setTimeout(() => setId(next), DELAY);
      },
      clear: () => {
         leave();
         setId(null);
      },
   };
}

/** What's behind the pointed block, or everything while there's none. */
export function WorkList({
   data,
   pointing,
   limit,
   className,
}: {
   data: HomeData;
   pointing: Pointing & { clear: () => void };
   limit: number;
   className?: string;
}) {
   const signal = checksOf(data).find(({ id }) => id === pointing.id)?.signal;

   if (!signal) {
      return <NamesCell data={data} limit={limit} className={className} />;
   }

   const kind = TASK_KINDS.find((one) => one === signal.id);

   return (
      <Cell
         title={`${signal.count} ${signal.label}`}
         href={signal.href}
         aside={
            <button
               type="button"
               onClick={pointing.clear}
               className="shrink-0 rounded-sm text-sm text-muted-foreground outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
               Show all
            </button>
         }
         className={className}
      >
         {kind ? <Names data={data} limit={limit} kinds={[kind]} /> : null}
         {signal.id === 'sync' ? (
            <div className="mt-2 text-sm">
               <p className="text-muted-foreground">
                  {signal.detail}. New orders and cancellations may be missing.
               </p>
               <Go href={signal.href} variant="outline" className="mt-3">
                  {signal.action}
               </Go>
            </div>
         ) : null}
         {signal.id === 'sold-out' || signal.id === 'low' ? (
            <Runners
               offers={offersBehind(data, signal.id)}
               from={1}
               className="mt-1 *:max-h-12"
            />
         ) : null}
      </Cell>
   );
}

const offersBehind = (data: HomeData, id: 'sold-out' | 'low') =>
   bestOffers(data).filter(({ stock, daysLeft }) =>
      id === 'sold-out'
         ? stock === 0
         : stock > 0 && daysLeft !== null && daysLeft < 5,
   );

/** One side of a sheet, with its own six columns and hairlines. */
export const Half = ({
   className,
   children,
}: {
   className?: string;
   children: React.ReactNode;
}) => (
   <div
      className={cn(
         'col-span-2 grid min-w-0 grid-cols-2 gap-px bg-border xl:grid-cols-6',
         className,
      )}
   >
      {children}
   </div>
);

/** The shop's side: numbers, months next to the winner, hours and delivery. */
export function ShopHalf({
   data,
   period,
   className,
}: {
   data: HomeData;
   period: Period;
   className?: string;
}) {
   const facts = factsOf(data, period);

   return (
      <Half
         className={cn(
            'xl:grid-rows-[auto_minmax(16rem,1.2fr)_minmax(14rem,1fr)]',
            className,
         )}
      >
         <FactCells
            facts={[facts[0], facts[1], facts[3]]}
            className="last:col-span-2 xl:col-span-2"
         />
         <MonthsCell
            data={data}
            title="Against November"
            className="xl:col-span-3"
         />
         <OffersCell
            data={data}
            period={period}
            runners={2}
            className="xl:col-span-3"
         />
         <HeatCell data={data} className="xl:col-span-4" />
         <LeaveCell data={data} className="xl:col-span-2" />
      </Half>
   );
}

/** The winner lying down, for a low and wide place. */
export function FlatWinner({
   data,
   period,
   className,
}: {
   data: HomeData;
   period: Period;
   className?: string;
}) {
   const [offer] = bestOffers(data, period);

   return (
      <Cell
         title="Best offer"
         href="/integrations/allegro/offers"
         className={className}
      >
         <div className="mt-2 flex flex-1 items-center gap-4">
            <OfferPicture
               look={offer.look}
               className="h-full max-h-28 min-h-20 w-28"
            />
            <div className="min-w-0 flex-1">
               <p className="line-clamp-2 text-sm font-medium">{offer.title}</p>
               <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                  <span className="text-3xl leading-none font-semibold tracking-tight text-foreground">
                     {offer.units}
                  </span>
                  sold, {roughMoney(offer.revenue)}
                  <OfferTrend offer={offer} />
                  <StockNote offer={offer} />
               </p>
            </div>
         </div>
      </Cell>
   );
}

/** Keeps a tall list from looking lost when little is in it. */
export const DoneLine = ({ data }: { data: HomeData }) => (
   <DoneToday
      data={data}
      className="mt-3 flex-row gap-3 border-t pt-3 [&>div]:flex-1 [&>div]:justify-end [&_dd]:text-xl [&_dt]:text-xs"
   />
);

export const more = (count: number, shown: number) =>
   count > shown ? `${count - shown} more` : plural(count, 'order');
