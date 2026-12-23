'use client';

import { useState } from 'react';
import type { HomeData, Period } from '../demo-home';
import { Half, WorkList, usePointing } from '../linked';
import {
   Cell,
   Checks,
   FactCells,
   HeatCell,
   LeaveCell,
   MonthsCell,
   OffersCell,
   Sheet,
   factsOf,
} from '../sheet';

/** Work, money and offers: a column for each question. */
export function D27Thirds({ data }: { data: HomeData }) {
   const [period, setPeriod] = useState<Period>('today');
   const pointing = usePointing();
   const facts = factsOf(data, period);

   return (
      <Sheet
         data={data}
         period={period}
         onPeriod={setPeriod}
         className="[--ink:var(--color-teal-600)] dark:[--ink:var(--color-teal-400)]"
      >
         <Half className="xl:col-span-4 xl:grid-rows-[minmax(17rem,1fr)_minmax(16rem,1fr)]">
            <Cell className="p-0 xl:col-span-6">
               <Checks
                  data={data}
                  look="tint"
                  pointing={pointing}
                  className="xl:max-2xl:[&_a_svg]:hidden"
               />
            </Cell>
            <WorkList
               data={data}
               pointing={pointing}
               limit={8}
               className="xl:col-span-6"
            />
         </Half>
         <Half className="xl:col-span-5 xl:grid-rows-[auto_minmax(13rem,1fr)_minmax(13rem,1fr)]">
            <FactCells facts={[facts[0], facts[1], facts[3]]} className="last:col-span-2 xl:col-span-2" />
            <MonthsCell data={data} className="xl:col-span-6" />
            <HeatCell data={data} className="xl:col-span-6" />
         </Half>
         <Half className="xl:col-span-3 xl:grid-rows-[1fr_auto]">
            <OffersCell
               data={data}
               period={period}
               runners={4}
               hasDays
               className="xl:col-span-6"
            />
            <LeaveCell data={data} className="xl:col-span-6" />
         </Half>
      </Sheet>
   );
}
