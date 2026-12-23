'use client';

import { useState } from 'react';
import type { HomeData, Period } from '../demo-home';
import {
   Cell,
   FactLines,
   HeatCell,
   LeaveCell,
   MonthsCell,
   NamesCell,
   OffersCell,
   Sheet,
   WayCells,
   factsOf,
} from '../sheet';

/** The way of an order is the first row; what it earned is below. */
export function C12Journey({ data }: { data: HomeData }) {
   const [period, setPeriod] = useState<Period>('today');

   return (
      <Sheet
         data={data}
         period={period}
         onPeriod={setPeriod}
         className="[--ink:var(--color-blue-600)] xl:grid-rows-[auto_minmax(15rem,1.1fr)_minmax(13rem,1fr)] dark:[--ink:var(--color-blue-400)]"
      >
         <WayCells data={data} />
         <NamesCell data={data} limit={7} className="xl:col-span-4" />
         <MonthsCell data={data} className="xl:col-span-5" />
         <OffersCell
            data={data}
            period={period}
            runners={5}
            hasDays
            className="xl:col-span-3 xl:row-span-2"
         />
         <Cell title="The numbers" className="xl:col-span-3">
            <FactLines facts={factsOf(data, period).slice(0, 5)} />
         </Cell>
         <HeatCell data={data} className="xl:col-span-4" />
         <LeaveCell data={data} className="xl:col-span-2" />
      </Sheet>
   );
}
