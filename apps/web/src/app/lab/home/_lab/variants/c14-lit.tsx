'use client';

import { useState } from 'react';
import type { HomeData, Period } from '../demo-home';
import { salesOf } from '../demo-home';
import { SalesColumns, Trend } from '../parts';
import {
   Cell,
   Checks,
   FactLines,
   HeatCell,
   LeaveCell,
   MonthsCell,
   NamesCell,
   OffersCell,
   Sheet,
   factsOf,
} from '../sheet';
import { roughMoney } from '../shared';

/** The checks are cells of the sheet itself, in full colour. */
export function C14Lit({ data }: { data: HomeData }) {
   const [period, setPeriod] = useState<Period>('today');
   const sales = salesOf(data, period);

   return (
      <Sheet
         data={data}
         period={period}
         onPeriod={setPeriod}
         className="xl:grid-rows-[minmax(20rem,1.35fr)_minmax(15rem,1fr)]"
      >
         <Cell className="p-0 xl:col-span-6">
            <Checks data={data} look="solid" />
         </Cell>
         <Cell
            title="Sales"
            href="/orders/repository"
            aside={`against ${sales.since}`}
            className="xl:col-span-3"
         >
            <p className="mt-1 flex flex-wrap items-center gap-x-3">
               <span className="text-4xl font-semibold tracking-tight">
                  {roughMoney(sales.revenue)}
               </span>
               <Trend now={sales.revenue} before={sales.before.revenue} />
            </p>
            <SalesColumns
               sales={sales}
               period={period}
               className="mt-3 h-28"
            />
            <FactLines
               facts={factsOf(data, period).slice(1, 5)}
               className="mt-3 border-t"
            />
         </Cell>
         <OffersCell data={data} period={period} className="xl:col-span-3" />
         <NamesCell data={data} limit={6} className="xl:col-span-3" />
         <MonthsCell data={data} className="xl:col-span-4" />
         <HeatCell data={data} className="xl:col-span-3" />
         <LeaveCell data={data} className="xl:col-span-2" />
      </Sheet>
   );
}
