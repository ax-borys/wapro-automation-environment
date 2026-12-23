'use client';

import { useState } from 'react';
import type { HomeData, Period } from '../demo-home';
import { bestOffers } from '../demo-home';
import {
   Cell,
   Checks,
   FactCells,
   HeatCell,
   LeaveCell,
   MonthsCell,
   NamesCell,
   Runners,
   Sheet,
   Winner,
   factsOf,
} from '../sheet';

/** The winner opens the page, with the runners-up beside it. */
export function C15Winner({ data }: { data: HomeData }) {
   const [period, setPeriod] = useState<Period>('month');
   const [first, ...rest] = bestOffers(data, period);

   return (
      <Sheet
         data={data}
         period={period}
         onPeriod={setPeriod}
         className="[--ink:var(--color-indigo-600)] xl:grid-rows-[minmax(18rem,1.3fr)_auto_minmax(14rem,1fr)] dark:[--ink:var(--color-indigo-400)]"
      >
         <Cell
            title="Best offer"
            href="/integrations/allegro/offers"
            className="xl:col-span-4"
         >
            <Winner offer={first} pictureClassName="[&>svg]:size-20" />
         </Cell>
         <Cell title="Right behind" className="xl:col-span-3">
            <Runners offers={rest.slice(0, 6)} className="mt-1" />
         </Cell>
         <Cell className="p-0 xl:col-span-5">
            <Checks data={data} look="tint" />
         </Cell>
         <FactCells facts={factsOf(data, period)} />
         <NamesCell data={data} limit={6} className="xl:col-span-3" />
         <MonthsCell data={data} className="xl:col-span-4" />
         <HeatCell data={data} className="xl:col-span-3" />
         <LeaveCell data={data} className="xl:col-span-2" />
      </Sheet>
   );
}
