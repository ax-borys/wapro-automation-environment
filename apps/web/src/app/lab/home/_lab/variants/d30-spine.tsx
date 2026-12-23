'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';
import { Columns } from '../charts';
import type { HomeData, Period } from '../demo-home';
import { NOW, refundsOf } from '../demo-home';
import { FlatWinner } from '../linked';
import { Trend, duration } from '../parts';
import type { Stage } from '../sheet';
import {
   Cell,
   Chips,
   FactLines,
   HeatCell,
   LeaveCell,
   MonthsCell,
   NameRow,
   Sheet,
   factsOf,
   stagesOf,
} from '../sheet';
import { plural, roughMoney } from '../shared';
import { signalsOf } from '../signals';

/** Every stop has its own row: the work on the left, its numbers beside it. */
export function D30Spine({ data }: { data: HomeData }) {
   const [period, setPeriod] = useState<Period>('today');
   const [came, toRecord, toSend, onTheWay] = stagesOf(data);
   const facts = factsOf(data, period);
   const times = data.recordingTimes;
   const refunds = refundsOf(period);
   const stock = signalsOf(data).filter(
      ({ id }) => id === 'sold-out' || id === 'low',
   );

   return (
      <Sheet
         data={data}
         period={period}
         onPeriod={setPeriod}
         className="[--ink:var(--color-blue-600)] xl:grid-rows-[minmax(13rem,1fr)_auto_auto_auto] dark:[--ink:var(--color-blue-400)]"
      >
         <Stop stage={came} names={2} />
         <MonthsCell data={data} className="xl:col-span-4" />
         <HeatCell data={data} className="xl:col-span-3" />

         <Stop stage={toRecord} names={2} />
         <Cell
            title="From order to document"
            aside={duration(times.at(-1) ?? 0)}
            className="xl:col-span-4"
         >
            <Columns
               caption="From order to document, last 14 days"
               className="mt-2 h-auto min-h-16 flex-1 [&>div:nth-child(2)]:hidden"
               columns={times.map((minutes, i) => ({
                  key: `${NOW.getDate() - times.length + 1 + i} December`,
                  value: minutes,
                  text: duration(minutes),
                  isStrong: i === times.length - 1,
               }))}
            />
         </Cell>
         <Cell title="The numbers" className="xl:col-span-3">
            <FactLines facts={facts.slice(0, 3)} />
         </Cell>

         <Stop
            stage={{ ...toSend, stops: [...toSend.stops, ...stock] }}
            names={2}
         />
         <FlatWinner data={data} period={period} className="xl:col-span-4" />
         <LeaveCell
            data={data}
            className="py-3 xl:col-span-3 [&_ul]:gap-0.5"
         />

         <Stop stage={onTheWay} names={1} isLast />
         <Cell title="Refunded" href="/orders/repository" className="xl:col-span-4">
            <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-sm text-muted-foreground">
               <span className="text-3xl font-semibold tracking-tight text-foreground">
                  {roughMoney(refunds.amount)}
               </span>
               {plural(refunds.orders, 'order')}
               <Trend now={refunds.orders} before={refunds.before} lessIsBetter />
            </p>
         </Cell>
         <Cell title="Arrived today" href="/orders/repository" className="xl:col-span-3">
            <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-sm text-muted-foreground">
               <span className="text-3xl font-semibold tracking-tight text-foreground">
                  {data.deliveredToday}
               </span>
               of {data.onTheWay + data.deliveredToday} parcels
            </p>
         </Cell>
      </Sheet>
   );
}

function Stop({
   stage,
   names,
   isLast = false,
}: {
   stage: Stage;
   names: number;
   isLast?: boolean;
}) {
   return (
      <Cell className="relative py-3 pl-11 xl:col-span-5">
         <span
            aria-hidden
            className={cn(
               'absolute left-[23px] w-px bg-foreground/20',
               isLast ? 'top-0 h-6' : 'inset-y-0',
               stage.name === 'Came in today' && 'top-6',
            )}
         />
         <span
            aria-hidden
            className={cn(
               'absolute top-[19px] left-4 size-[15px] rounded-full border-4 bg-background',
               stage.stops.length ? 'border-foreground' : 'border-green-600',
            )}
         />
         <h2 className="flex items-baseline gap-2">
            <span className="text-2xl leading-7 font-semibold tracking-tight">
               {stage.value}
            </span>
            <span className="truncate text-sm">{stage.name}</span>
            <span className="ml-auto text-sm whitespace-nowrap text-muted-foreground">
               {stage.detail}
            </span>
         </h2>
         <div className="mt-1.5 [&_a]:py-0.5">
            <Chips signals={stage.stops} clear={stage.clear} />
         </div>
         <ul className="mt-1">
            {stage.tasks.slice(0, names).map((task) => (
               <li key={task.id} className="flex">
                  <NameRow task={task} />
               </li>
            ))}
         </ul>
      </Cell>
   );
}
