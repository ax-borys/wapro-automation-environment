'use client';

import { useState } from 'react';
import type { HomeData, Period } from '../demo-home';
import { salesOf } from '../demo-home';
import { Half, WorkList, usePointing } from '../linked';
import { MonthGrowth, Trend } from '../parts';
import {
   Cell,
   Checks,
   FactLines,
   HeatCell,
   LeaveCell,
   OffersCell,
   Sheet,
   factsOf,
} from '../sheet';
import { plural, roughMoney } from '../shared';

/** Almost no colour, so the one red block can't be missed. */
export function D26Quiet({ data }: { data: HomeData }) {
   const [period, setPeriod] = useState<Period>('today');
   const pointing = usePointing();
   const sales = salesOf(data, period);
   const facts = factsOf(data, period);

   return (
      <Sheet data={data} period={period} onPeriod={setPeriod}>
         <Half className="xl:col-span-5 xl:grid-rows-[minmax(17rem,1fr)_minmax(16rem,1fr)]">
            <Cell className="p-0 xl:col-span-6">
               <Checks data={data} look="calm" pointing={pointing} />
            </Cell>
            <WorkList
               data={data}
               pointing={pointing}
               limit={8}
               className="xl:col-span-6"
            />
         </Half>
         <Half className="xl:col-span-7 xl:grid-rows-[minmax(17rem,1.15fr)_minmax(16rem,1fr)]">
            <Cell className="xl:col-span-4">
               <h2 className="text-sm font-medium">Sales</h2>
               <p className="mt-1 text-5xl font-semibold tracking-tight">
                  {roughMoney(sales.revenue)}
               </p>
               <p className="mt-2 mb-4 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                  <Trend now={sales.revenue} before={sales.before.revenue} />
                  against {sales.since}, {plural(sales.orders, 'order')}
               </p>
               <MonthGrowth data={data} className="min-h-32 flex-1" />
            </Cell>
            <OffersCell
               data={data}
               period={period}
               runners={2}
               className="xl:col-span-2"
            />
            <HeatCell data={data} className="xl:col-span-4" />
            <Half className="grid-cols-1 xl:grid-cols-1 xl:grid-rows-[1fr_auto]">
               <LeaveCell data={data} />
               <Cell className="py-2">
                  <FactLines
                     facts={[facts[3], facts[5]]}
                     className="*:h-8"
                  />
               </Cell>
            </Half>
         </Half>
      </Sheet>
   );
}
