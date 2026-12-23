'use client';

import { useState } from 'react';
import type { HomeData, Period } from '../demo-home';
import {
   Checks,
   Cell,
   FactCells,
   HeatCell,
   LeaveCell,
   MonthsCell,
   NamesCell,
   OffersCell,
   Sheet,
   factsOf,
} from '../sheet';

/** Everything that was liked, on one sheet: numbers, work, charts. */
export function C11Full({ data }: { data: HomeData }) {
   const [period, setPeriod] = useState<Period>('today');

   return (
      <Sheet
         data={data}
         period={period}
         onPeriod={setPeriod}
         className="xl:grid-rows-[auto_minmax(17rem,1.15fr)_minmax(14rem,1fr)]"
      >
         <FactCells facts={factsOf(data, period)} />
         <Cell className="p-0 xl:col-span-5">
            <Checks data={data} look="tint" />
         </Cell>
         <NamesCell data={data} limit={8} className="xl:col-span-4" />
         <OffersCell
            data={data}
            period={period}
            runners={2}
            className="xl:col-span-3"
         />
         <MonthsCell data={data} className="xl:col-span-5" />
         <HeatCell data={data} className="xl:col-span-4" />
         <LeaveCell data={data} className="xl:col-span-3" />
      </Sheet>
   );
}
