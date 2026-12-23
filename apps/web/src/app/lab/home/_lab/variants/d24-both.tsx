'use client';

import { useState } from 'react';
import { Columns } from '../charts';
import type { HomeData, Period } from '../demo-home';
import {
   NOW,
   PERIODS,
   REFUNDED_DAILY,
   SENT_DAILY,
   salesOf,
} from '../demo-home';
import { Half, WorkList, usePointing } from '../linked';
import { MonthGrowth, SalesColumns, duration } from '../parts';
import {
   Cell,
   Checks,
   FactCells,
   HeatCell,
   LeaveCell,
   OffersCell,
   Sheet,
   factsOf,
} from '../sheet';
import { plural } from '../shared';

/** Blocks on the left change the list, numbers on the right the chart. */
export function D24Both({ data }: { data: HomeData }) {
   const [period, setPeriod] = useState<Period>('month');
   const work = usePointing();
   const number = usePointing('Sales');

   return (
      <Sheet
         data={data}
         period={period}
         onPeriod={setPeriod}
         className="[--ink:var(--color-indigo-600)] dark:[--ink:var(--color-indigo-400)]"
      >
         <Half className="xl:col-span-5 xl:grid-rows-[minmax(17rem,1fr)_minmax(16rem,1fr)]">
            <Cell className="p-0 xl:col-span-6">
               <Checks data={data} look="tint" pointing={work} />
            </Cell>
            <WorkList
               data={data}
               pointing={work}
               limit={8}
               className="xl:col-span-6"
            />
         </Half>
         <Half className="xl:col-span-7 xl:grid-rows-[auto_auto_minmax(14rem,1.2fr)_minmax(13rem,1fr)]">
            <FactCells
               facts={factsOf(data, period)}
               pointing={number}
               className="xl:col-span-2 *:py-2"
            />
            <NumberChart
               data={data}
               period={period}
               name={number.id ?? 'Sales'}
            />
            <OffersCell
               data={data}
               period={period}
               runners={1}
               className="xl:col-span-2"
            />
            <HeatCell data={data} className="xl:col-span-4" />
            <LeaveCell data={data} className="xl:col-span-2" />
         </Half>
      </Sheet>
   );
}

const byDay = (values: Array<number>, textOf: (value: number) => string) =>
   values.map((value, i) => ({
      key: `${NOW.getDate() - values.length + 1 + i} December`,
      value,
      text: textOf(value),
      label: i % 5 ? undefined : String(NOW.getDate() - values.length + 1 + i),
      isStrong: i === values.length - 1,
   }));

/** The history of the number that's pointed at. */
export function NumberChart({
   data,
   period,
   name,
   className = 'xl:col-span-4',
}: {
   data: HomeData;
   period: Period;
   name: string;
   className?: string;
}) {
   const sales = salesOf(data, period);
   const size = 'mt-3 min-h-28 flex-1';
   const charts = {
      Sales: {
         title: 'December against November',
         chart: <MonthGrowth data={data} className="mt-2 min-h-32 flex-1" />,
      },
      Orders: {
         title: `Orders, ${PERIODS[period]}`,
         chart: (
            <Columns
               caption="Orders"
               className={size}
               columns={sales.columns.map(({ key, label, orders }, i) => ({
                  key,
                  label,
                  value: orders,
                  text: plural(orders, 'order'),
                  isStrong: i === sales.columns.length - 1,
               }))}
            />
         ),
      },
      'Average order': {
         title: `Sales, ${PERIODS[period]}`,
         chart: <SalesColumns sales={sales} period={period} className={size} />,
      },
      Refunded: {
         title: 'Refunded orders by day',
         chart: (
            <Columns
               caption="Refunded orders by day"
               className={size}
               columns={byDay(REFUNDED_DAILY, (n) => plural(n, 'order'))}
            />
         ),
      },
      'Recorded in': {
         title: 'From order to document, last 14 days',
         chart: (
            <Columns
               caption="From order to document"
               className={size}
               columns={byDay(data.recordingTimes, duration)}
            />
         ),
      },
      'On the way': {
         title: 'Orders sent by day',
         chart: (
            <Columns
               caption="Orders sent by day"
               className={size}
               columns={byDay(SENT_DAILY, (n) => plural(n, 'order'))}
            />
         ),
      },
   };
   const isNumber = (value: string): value is keyof typeof charts =>
      value in charts;
   const { title, chart } = charts[isNumber(name) ? name : 'Sales'];

   return (
      <Cell
         title={title}
         className={className}
      >
         {chart}
      </Cell>
   );
}
