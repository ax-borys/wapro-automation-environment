'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';
import type { HomeData, Period } from '../demo-home';
import {
   Cell,
   Chips,
   FactCells,
   HeatCell,
   MonthsCell,
   NameRow,
   OffersCell,
   Sheet,
   factsOf,
   stagesOf,
} from '../sheet';
import { signalsOf } from '../signals';
import { Deliveries } from '../parts';

/** The way goes down the page, with the names that are stuck at each stop. */
export function C19Line({ data }: { data: HomeData }) {
   const [period, setPeriod] = useState<Period>('today');
   const facts = factsOf(data, period);
   const stock = signalsOf(data).filter(
      ({ id }) => id === 'sold-out' || id === 'low',
   );

   return (
      <Sheet
         data={data}
         period={period}
         onPeriod={setPeriod}
         className="[--ink:var(--color-blue-600)] xl:grid-rows-[auto_minmax(17rem,1.08fr)_minmax(14rem,1fr)] dark:[--ink:var(--color-blue-400)]"
      >
         <Cell
            title="Orders on their way"
            href="/orders/pending"
            className="xl:col-span-5 xl:row-span-3"
         >
            <Line data={data} />
         </Cell>
         <FactCells
            facts={[facts[0], facts[3]]}
            className="xl:col-span-2"
         />
         <FactCells facts={[facts[4]]} className="col-span-2 xl:col-span-3" />
         <MonthsCell data={data} className="xl:col-span-4" />
         <OffersCell
            data={data}
            period={period}
            runners={2}
            className="xl:col-span-3"
         />
         <HeatCell data={data} className="xl:col-span-4" />
         <Cell
            title="Stock"
            href="/integrations/allegro/offers"
            className="xl:col-span-3"
         >
            <div className="mt-1.5 [&_a]:px-1.5 [&_a]:text-xs">
               <Chips signals={stock} clear="Enough of everything" />
            </div>
            <h3 className="mt-3 border-t pt-3 text-sm font-medium">
               How orders leave
            </h3>
            <div className="mt-1 flex flex-1 flex-col">
               <Deliveries data={data} />
            </div>
         </Cell>
      </Sheet>
   );
}

function Line({ data }: { data: HomeData }) {
   return (
      <ol className="mt-3 flex flex-1 flex-col">
         {stagesOf(data).map((stage) => (
            <li
               key={stage.name}
               className="group/stop relative flex flex-1 flex-col pb-2 pl-7 last:flex-none last:pb-0"
            >
               <span
                  aria-hidden
                  className="absolute top-3 bottom-0 left-[7px] w-px bg-border group-last/stop:hidden"
               />
               <span
                  aria-hidden
                  className={cn(
                     'absolute top-1.5 left-0 size-[15px] rounded-full border-4 bg-background',
                     stage.stops.length ? 'border-foreground' : 'border-green-600',
                  )}
               />
               <h3 className="flex items-baseline gap-2">
                  <span className="text-2xl leading-7 font-semibold tracking-tight">
                     {stage.value}
                  </span>
                  <span className="text-sm">{stage.name}</span>
                  <span className="ml-auto text-sm text-muted-foreground">
                     {stage.detail}
                  </span>
               </h3>
               <div className="mt-1.5">
                  <Chips signals={stage.stops} clear={stage.clear} />
               </div>
               <ul className="mt-1">
                  {stage.tasks.slice(0, 3).map((task) => (
                     <li key={task.id} className="flex">
                        <NameRow task={task} />
                     </li>
                  ))}
               </ul>
            </li>
         ))}
      </ol>
   );
}
