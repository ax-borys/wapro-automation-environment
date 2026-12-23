'use client';

import { useState } from 'react';
import type { HomeData, Period } from '../demo-home';
import { WorkList, usePointing } from '../linked';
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

/** Full sheet, with a wide list beside the blocks that follows them. */
export function D23LinkedSheet({ data }: { data: HomeData }) {
   const [period, setPeriod] = useState<Period>('today');
   const pointing = usePointing();

   return (
      <Sheet
         data={data}
         period={period}
         onPeriod={setPeriod}
         className="[--ink:var(--color-blue-600)] xl:grid-rows-[auto_minmax(17rem,1.2fr)_minmax(14rem,1fr)] dark:[--ink:var(--color-blue-400)]"
      >
         <FactCells facts={factsOf(data, period)} />
         <Cell className="p-0 xl:col-span-4">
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
            className="xl:col-span-5"
         />
         <OffersCell
            data={data}
            period={period}
            runners={2}
            className="xl:col-span-3"
         />
         <MonthsCell data={data} className="xl:col-span-4" />
         <HeatCell data={data} className="xl:col-span-5" />
         <LeaveCell data={data} className="xl:col-span-3" />
      </Sheet>
   );
}
