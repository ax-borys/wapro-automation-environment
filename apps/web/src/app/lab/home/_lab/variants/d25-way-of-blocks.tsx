'use client';

import { ArrowRightIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import type { HomeData, Period } from '../demo-home';
import { WorkList, usePointing } from '../linked';
import type { Pointing } from '../sheet';
import {
   Cell,
   CheckCell,
   FactLines,
   HeatCell,
   LeaveCell,
   MonthsCell,
   OffersCell,
   Sheet,
   checksOf,
   factsOf,
   stagesOf,
} from '../sheet';

/** Which checks can stop an order at each stop of its way. */
const STOPS = [
   { ids: ['sync', 'failure'], className: 'xl:col-span-2', columns: 'grid-cols-2' },
   {
      ids: ['unlinked', 'receipt', 'invoice'],
      className: 'xl:col-span-3',
      columns: 'grid-cols-3',
   },
   {
      ids: ['sold-out', 'low', 'send'],
      className: 'xl:col-span-3',
      columns: 'grid-cols-3',
   },
   { ids: ['refund'], className: 'xl:col-span-1', columns: 'grid-cols-1' },
];

/** The nine blocks stand on the way of an order, where each one stops it. */
export function D25WayOfBlocks({ data }: { data: HomeData }) {
   const [period, setPeriod] = useState<Period>('today');
   const pointing = usePointing();

   return (
      <Sheet
         data={data}
         period={period}
         onPeriod={setPeriod}
         className="[--ink:var(--color-blue-600)] xl:grid-rows-[auto_minmax(16rem,1.2fr)_minmax(13rem,1fr)] dark:[--ink:var(--color-blue-400)]"
      >
         <Way data={data} pointing={pointing} />
         <WorkList
            data={data}
            pointing={pointing}
            limit={7}
            className="xl:col-span-5"
         />
         <MonthsCell data={data} className="xl:col-span-4" />
         <OffersCell
            data={data}
            period={period}
            runners={6}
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

function Way({ data, pointing }: { data: HomeData; pointing: Pointing }) {
   const checks = checksOf(data);

   return (
      <ol className="col-span-2 grid gap-px sm:grid-cols-2 xl:col-span-12 xl:grid-cols-[repeat(8,minmax(0,1fr))_minmax(0,1.5fr)]">
         {stagesOf(data).map(({ name, value, detail }, i) => (
            <li
               key={name}
               className={cn(
                  'relative flex min-w-0 flex-col gap-px',
                  STOPS[i].className,
               )}
            >
               <h2 className="flex min-w-0 items-baseline gap-2 bg-background px-3 py-2 text-sm">
                  <span className="text-xl font-semibold tracking-tight">
                     {value}
                  </span>
                  <span className="whitespace-nowrap">{name}</span>
                  <span className="truncate pr-3 text-xs text-muted-foreground">
                     {detail}
                  </span>
               </h2>
               <ul className={cn(
                     'grid min-h-24 flex-1 gap-px xl:max-2xl:[&_a]:px-2 xl:max-2xl:[&_a_svg]:hidden',
                     STOPS[i].columns,
                  )}>
                  {STOPS[i].ids
                     .flatMap((id) => checks.find((check) => check.id === id) ?? [])
                     .map((check) => (
                        <CheckCell
                           key={check.id}
                           check={check}
                           look="tint"
                           pointing={pointing}
                        />
                     ))}
               </ul>
               {i < 3 ? (
                  <span
                     aria-hidden
                     className="absolute top-2.5 -right-3 z-10 hidden size-6 items-center justify-center rounded-full border bg-background xl:flex"
                  >
                     <ArrowRightIcon className="size-3" />
                  </span>
               ) : null}
            </li>
         ))}
      </ol>
   );
}
