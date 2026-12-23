'use client';

import { useState } from 'react';
import type { HomeData, Period } from '../demo-home';
import { TASK_KINDS, bestOffers, salesOf } from '../demo-home';
import { AllClear, DoneToday, SalesColumns } from '../parts';
import {
   Cell,
   Checks,
   FactLines,
   HeatCell,
   LeaveCell,
   MonthsCell,
   Names,
   OffersCell,
   Runners,
   Sheet,
   checksOf,
   factsOf,
} from '../sheet';
import { Go } from '../shared';

/** Nine checks in one line. Point at one to see who's behind the number. */
export function C13Preview({ data }: { data: HomeData }) {
   const [period, setPeriod] = useState<Period>('today');
   const [pointed, setPointed] = useState<string | null>(null);
   const sales = salesOf(data, period);

   return (
      <Sheet
         data={data}
         period={period}
         onPeriod={setPeriod}
         className="xl:grid-rows-[auto_minmax(15rem,1.2fr)_minmax(14rem,1fr)]"
      >
         <Cell className="p-0 xl:col-span-12">
            <Checks
               data={data}
               look="tint"
               onPoint={setPointed}
               className="*:min-h-24 xl:grid-cols-9 xl:[&_a]:px-2 xl:[&_a_svg]:hidden"
            />
         </Cell>
         <Behind data={data} id={pointed} />
         <Cell title="Sales" aside={`against ${sales.since}`} className="xl:col-span-4">
            <SalesColumns
               sales={sales}
               period={period}
               className="mt-3 min-h-28 flex-1"
            />
         </Cell>
         <OffersCell
            data={data}
            period={period}
            runners={2}
            className="xl:col-span-3"
         />
         <Cell title="The numbers" className="xl:col-span-3">
            <FactLines facts={factsOf(data, period)} />
         </Cell>
         <MonthsCell data={data} className="xl:col-span-4" />
         <HeatCell data={data} className="xl:col-span-3" />
         <LeaveCell data={data} className="xl:col-span-2" />
      </Sheet>
   );
}

/** The orders or offers of the pointed check, at first of the fullest one. */
function Behind({ data, id }: { data: HomeData; id: string | null }) {
   const lit = checksOf(data).flatMap(({ signal }) => signal ?? []);
   const signal =
      lit.find((one) => one.id === id) ??
      lit.toSorted((a, b) => b.count - a.count).at(0);

   if (!signal) {
      return (
         <Cell title="Nothing is waiting" className="xl:col-span-5">
            <div className="mt-2 flex flex-1 flex-col justify-between gap-3">
               <AllClear tone="todo" />
               <DoneToday data={data} />
            </div>
         </Cell>
      );
   }

   const kind = TASK_KINDS.find((one) => one === signal.id);
   const offers = bestOffers(data).filter(({ stock, daysLeft }) =>
      signal.id === 'sold-out'
         ? stock === 0
         : stock > 0 && daysLeft !== null && daysLeft < 5,
   );

   return (
      <Cell
         title={`${signal.count} ${signal.label}`}
         aside={<Go href={signal.href}>{signal.action}</Go>}
         className="xl:col-span-5"
      >
         {kind ? <Names data={data} limit={7} kinds={[kind]} /> : null}
         {signal.id === 'sync' ? (
            <p className="mt-2 text-sm text-muted-foreground">
               {signal.detail}. New orders and cancellations may be missing.
            </p>
         ) : null}
         {kind || signal.id === 'sync' ? null : (
            <Runners offers={offers} from={1} className="mt-1" />
         )}
      </Cell>
   );
}
