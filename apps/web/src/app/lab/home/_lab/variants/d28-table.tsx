'use client';

import Link from 'next/link';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import type { HomeData, Period, Task } from '../demo-home';
import { NOW, tasksOf } from '../demo-home';
import { DoneLine, more, usePointing } from '../linked';
import { AllClear } from '../parts';
import type { Pointing } from '../sheet';
import {
   Cell,
   Checks,
   FactLines,
   HeatCell,
   LeaveCell,
   MonthsCell,
   OffersCell,
   Sheet,
   factsOf,
} from '../sheet';
import { KindIcon, age, kindMeta, money } from '../shared';

const VISIBLE = 8;

/** The work as a table: who, what, how much, how long, and what to do. */
export function D28Table({ data }: { data: HomeData }) {
   const [period, setPeriod] = useState<Period>('today');
   const pointing = usePointing();

   return (
      <Sheet
         data={data}
         period={period}
         onPeriod={setPeriod}
         className="xl:grid-rows-[auto_minmax(17rem,1.25fr)_minmax(13rem,1fr)]"
      >
         <Cell className="p-0 xl:col-span-12">
            <Checks
               data={data}
               look="tint"
               pointing={pointing}
               className="*:min-h-24 xl:grid-cols-9 xl:[&_a]:px-2 xl:[&_a_svg]:hidden"
            />
         </Cell>
         <Work data={data} pointing={pointing} />
         <OffersCell
            data={data}
            period={period}
            runners={2}
            className="xl:col-span-3"
         />
         <Cell title="The numbers" className="xl:col-span-3">
            <FactLines facts={factsOf(data, period).slice(0, 5)} />
         </Cell>
         <MonthsCell data={data} className="xl:col-span-4" />
         <HeatCell data={data} className="xl:col-span-3" />
         <LeaveCell data={data} className="xl:col-span-2" />
      </Sheet>
   );
}

function Work({ data, pointing }: { data: HomeData; pointing: Pointing }) {
   const all = tasksOf(
      data,
      'failure',
      'refund',
      'unlinked',
      'receipt',
      'invoice',
      'send',
   );
   const own = all.filter(({ kind }) => kind === pointing.id);
   const tasks = own.length ? own : all;

   return (
      <Cell
         title={own.length ? kindMeta[own[0].kind].name : 'Waiting longest'}
         href="/orders/pending"
         aside={more(tasks.length, VISIBLE)}
         className="xl:col-span-9"
      >
         {tasks.length ? (
            <table className="mt-1 w-full text-sm">
               <thead className="sr-only">
                  <tr>
                     <th>Buyer</th>
                     <th>What</th>
                     <th>Total</th>
                     <th>Waiting</th>
                     <th>What to do</th>
                  </tr>
               </thead>
               <tbody className="divide-y border-y">
                  {tasks.slice(0, VISIBLE).map((task) => (
                     <Row key={task.id} task={task} />
                  ))}
               </tbody>
            </table>
         ) : (
            <div className="mt-2 flex flex-1 flex-col justify-between">
               <AllClear tone="todo" />
               <DoneLine data={data} />
            </div>
         )}
      </Cell>
   );
}

function Row({ task }: { task: Task }) {
   const isOld = NOW.getTime() - task.placedAt.getTime() > 24 * 60 * 60 * 1000;

   return (
      <tr className="h-8 hover:bg-muted/60 [&>td]:pr-4 [&>td:last-child]:pr-0">
         <td className="max-w-44">
            <span className="flex items-center gap-2.5">
               <KindIcon kind={task.kind} />
               <span className="truncate font-medium">{task.buyer}</span>
            </span>
         </td>
         <td className="w-full max-w-0 truncate text-muted-foreground">
            {task.note ?? task.items}
         </td>
         <td className="hidden text-right whitespace-nowrap tabular-nums sm:table-cell">
            {task.total ? money(task.total) : '–'}
         </td>
         <td
            className={cn(
               'text-right whitespace-nowrap text-muted-foreground tabular-nums',
               isOld && 'font-medium text-red-700 dark:text-red-400',
            )}
         >
            {age(task.placedAt)}
         </td>
         <td className="whitespace-nowrap">
            <Link
               href={kindMeta[task.kind].href}
               className="rounded-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
               {kindMeta[task.kind].action}
            </Link>
         </td>
      </tr>
   );
}
