'use client';

import { CheckIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import type { HomeData, Period } from '../demo-home';
import { salesOf } from '../demo-home';
import { SalesColumns, SignalRow, Trend } from '../parts';
import {
   Cell,
   FactLines,
   HeatCell,
   LeaveCell,
   MonthsCell,
   NamesCell,
   OffersCell,
   Sheet,
   checksOf,
   factsOf,
} from '../sheet';
import { roughMoney } from '../shared';

/** Three columns, each cut where its own content ends, like a newspaper. */
export function C18Columns({ data }: { data: HomeData }) {
   const [period, setPeriod] = useState<Period>('today');
   const sales = salesOf(data, period);

   return (
      <Sheet
         data={data}
         period={period}
         onPeriod={setPeriod}
         className="[--ink:var(--color-teal-600)] dark:[--ink:var(--color-teal-400)]"
      >
         <Stack className="xl:col-span-4">
            <Cell title="Nine checks" className="flex-[3]">
               <CheckList data={data} />
            </Cell>
            <NamesCell data={data} limit={4} className="flex-[2]" />
         </Stack>
         <Stack className="xl:col-span-5">
            <Cell
               title="Sales"
               href="/orders/repository"
               aside={`against ${sales.since}`}
               className="flex-1"
            >
               <p className="mt-1 flex items-center gap-3">
                  <span className="text-4xl font-semibold tracking-tight">
                     {roughMoney(sales.revenue)}
                  </span>
                  <Trend now={sales.revenue} before={sales.before.revenue} />
               </p>
               <SalesColumns
                  sales={sales}
                  period={period}
                  className="mt-2 min-h-20 flex-1"
               />
            </Cell>
            <MonthsCell data={data} className="flex-1" />
            <HeatCell data={data} className="flex-1" />
         </Stack>
         <Stack className="xl:col-span-3">
            <OffersCell
               data={data}
               period={period}
               runners={2}
               className="flex-[2]"
            />
            <Cell title="The numbers">
               <FactLines
                  facts={factsOf(data, period).slice(3, 5)}
                  className="*:h-8"
               />
            </Cell>
            <LeaveCell data={data} className="flex-1" />
         </Stack>
      </Sheet>
   );
}

const Stack = ({
   className,
   children,
}: {
   className?: string;
   children: React.ReactNode;
}) => (
   <div className={cn('col-span-2 flex min-w-0 flex-col gap-px', className)}>
      {children}
   </div>
);

const CheckList = ({ data }: { data: HomeData }) => (
   <ul className="mt-1 flex flex-1 flex-col justify-between">
      {checksOf(data).map(({ id, name, signal }) => (
         <li key={id}>
            {signal ? (
               <SignalRow signal={signal} isCompact />
            ) : (
               <span className="flex min-h-9 items-center gap-3 text-sm text-muted-foreground">
                  <span className="flex size-7 items-center justify-center">
                     <CheckIcon
                        aria-label="Fine"
                        className="size-4 text-green-600 dark:text-green-400"
                     />
                  </span>
                  {name}
               </span>
            )}
         </li>
      ))}
   </ul>
);
