'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';
import type { HomeData, Period } from '../demo-home';
import {
   DoneLine,
   Half,
   ShopHalf,
   more,
   usePointing,
} from '../linked';
import { AllClear } from '../parts';
import type { Pointing, Stage } from '../sheet';
import { Cell, Chips, NameRow, Sheet, pointerOn, stagesOf } from '../sheet';
import { signalsOf } from '../signals';

/** The line chooses, the list beside it answers, the shop is on the right. */
export function D22Stops({ data }: { data: HomeData }) {
   const [period, setPeriod] = useState<Period>('today');
   const pointing = usePointing('Waiting for a document');
   const stock = signalsOf(data).filter(
      ({ id }) => id === 'sold-out' || id === 'low',
   );
   // Without stock nothing can be packed, so it stops orders there.
   const stages = stagesOf(data).map((stage) =>
      stage.name === 'Waiting for a parcel'
         ? { ...stage, stops: [...stage.stops, ...stock] }
         : stage,
   );
   const shown = stages.find(({ name }) => name === pointing.id) ?? stages[1];

   return (
      <Sheet
         data={data}
         period={period}
         onPeriod={setPeriod}
         className="[--ink:var(--color-blue-600)] dark:[--ink:var(--color-blue-400)]"
      >
         <Half className="xl:col-span-6">
            <Cell
               title="Orders on their way"
               href="/orders/pending"
               className="xl:col-span-3"
            >
               <ol className="mt-2 flex flex-1 flex-col">
                  {stages.map((stage) => (
                     <Stop key={stage.name} stage={stage} pointing={pointing} />
                  ))}
               </ol>
            </Cell>
            <Cell
               title={shown.name}
               href="/orders/pending"
               aside={more(shown.tasks.length, 12)}
               className="xl:col-span-3"
            >
               {shown.tasks.length ? (
                  <ul className="mt-1 flex flex-1 flex-col divide-y">
                     {shown.tasks.slice(0, 12).map((task) => (
                        <li key={task.id} className="flex max-h-12 flex-1">
                           <NameRow task={task} />
                        </li>
                     ))}
                  </ul>
               ) : (
                  <div className="mt-2 flex-1">
                     <AllClear tone="todo" />
                  </div>
               )}
               <DoneLine data={data} />
            </Cell>
         </Half>
         <ShopHalf data={data} period={period} className="xl:col-span-6" />
      </Sheet>
   );
}

function Stop({ stage, pointing }: { stage: Stage; pointing: Pointing }) {
   const isShown = pointing.id === stage.name;

   return (
      <li
         {...pointerOn(stage.name, pointing)}
         className={cn(
            'group/stop relative -mx-2 flex flex-1 flex-col rounded-lg py-2 pr-2 pl-9 transition-colors',
            isShown && 'bg-muted',
         )}
      >
         <span
            aria-hidden
            className="absolute top-5 -bottom-3 left-[15px] w-px bg-foreground/20 group-last/stop:hidden"
         />
         <span
            aria-hidden
            className={cn(
               'absolute top-3.5 left-2 size-[15px] rounded-full border-4 bg-background',
               stage.stops.length ? 'border-foreground' : 'border-green-600',
            )}
         />
         <h3 className="flex items-baseline gap-2">
            <span className="text-2xl leading-7 font-semibold tracking-tight">
               {stage.value}
            </span>
            <span className="truncate text-sm">{stage.name}</span>
         </h3>
         <p className="mb-2 text-xs text-muted-foreground">{stage.detail}</p>
         <Chips signals={stage.stops} clear={stage.clear} />
      </li>
   );
}
