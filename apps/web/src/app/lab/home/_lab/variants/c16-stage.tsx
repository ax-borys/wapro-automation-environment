'use client';

import { useState } from 'react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Heat } from '../charts';
import type { HomeData, Period } from '../demo-home';
import { salesOf } from '../demo-home';
import { Deliveries, MonthGrowth, SalesColumns } from '../parts';
import {
   Cell,
   Checks,
   FactLines,
   NamesCell,
   OffersCell,
   Sheet,
   factsOf,
} from '../sheet';

const CHARTS = {
   sales: 'Sales',
   months: 'Against November',
   rhythm: 'When buyers order',
   leave: 'How orders leave',
} as const;

type Chart = keyof typeof CHARTS;

const isChart = (value: string): value is Chart => value in CHARTS;

/** One large chart at a time, so the rest of the page can stay calm. */
export function C16Stage({ data }: { data: HomeData }) {
   const [period, setPeriod] = useState<Period>('today');
   const [chart, setChart] = useState<Chart>('months');

   return (
      <Sheet
         data={data}
         period={period}
         onPeriod={setPeriod}
         className="[--ink:var(--color-blue-600)] xl:grid-rows-[minmax(18rem,1.2fr)_minmax(16rem,1fr)] dark:[--ink:var(--color-blue-400)]"
      >
         <Cell className="xl:col-span-9">
            <Tabs
               value={chart}
               onValueChange={(value) => {
                  if (isChart(value)) {
                     setChart(value);
                  }
               }}
            >
               <TabsList aria-label="Chart" className="h-auto! flex-wrap">
                  {Object.entries(CHARTS).map(([id, name]) => (
                     <TabsTrigger key={id} value={id} className="flex-none">
                        {name}
                     </TabsTrigger>
                  ))}
               </TabsList>
            </Tabs>
            <div className="mt-4 flex min-h-48 flex-1 flex-col *:flex-1">
               {chart === 'sales' ? (
                  <SalesColumns
                     sales={salesOf(data, period)}
                     period={period}
                     className="h-auto"
                  />
               ) : null}
               {chart === 'months' ? <MonthGrowth data={data} /> : null}
               {chart === 'rhythm' ? (
                  <Heat rhythm={data.rhythm} from={6} />
               ) : null}
               {chart === 'leave' ? <Deliveries data={data} /> : null}
            </div>
         </Cell>
         <OffersCell data={data} period={period} className="xl:col-span-3" />
         <Cell className="p-0 xl:col-span-5">
            <Checks data={data} look="quiet" />
         </Cell>
         <NamesCell data={data} limit={7} className="xl:col-span-4" />
         <Cell title="The numbers" className="xl:col-span-3">
            <FactLines facts={factsOf(data, period)} />
         </Cell>
      </Sheet>
   );
}
