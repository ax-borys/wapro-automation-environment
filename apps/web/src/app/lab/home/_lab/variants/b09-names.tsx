'use client';

import { ArrowRightIcon } from '@phosphor-icons/react';
import Link from 'next/link';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { Columns } from '../charts';
import type { HomeData, Task } from '../demo-home';
import { NOW, bestOffers, groupsOf, salesOf } from '../demo-home';
import {
   AllClear,
   Board,
   DoneToday,
   MonthGrowth,
   OfferRow,
   SignalRow,
   Tile,
   TileTitle,
   Trend,
   duration,
} from '../parts';
import {
   Go,
   KindIcon,
   SyncLine,
   age,
   kindMeta,
   plural,
   roughMoney,
} from '../shared';
import { signalsOf, withTone } from '../signals';

/** Names instead of counts: the orders that have waited longest. */
export function B09Names({ data }: { data: HomeData }) {
   const signals = signalsOf(data);
   const wrong = withTone(signals, 'wrong');
   const missing = withTone(signals, 'missing');
   const today = salesOf(data, 'today');
   const month = salesOf(data, 'month');
   const times = data.recordingTimes;

   return (
      <Board className="xl:grid-rows-[auto_minmax(13rem,1fr)_minmax(13rem,1fr)]">
         <Waiting data={data} />

         <Tile className="xl:col-span-3">
            <TileTitle>Wrong</TileTitle>
            <div className="mt-1.5">
               {wrong.map((signal) => (
                  <SignalRow key={signal.id} signal={signal} isCompact />
               ))}
               {wrong.length ? null : <AllClear tone="wrong" />}
            </div>
         </Tile>
         <Tile className="xl:col-span-4">
            <TileTitle>Missing</TileTitle>
            <div className="mt-1.5">
               {missing.map((signal) => (
                  <SignalRow key={signal.id} signal={signal} isCompact />
               ))}
               {missing.length ? null : <AllClear tone="missing" />}
            </div>
         </Tile>

         <Tile className="[--ink:var(--color-blue-600)] xl:col-span-7 dark:[--ink:var(--color-blue-400)]">
            <div className="flex flex-wrap justify-between gap-x-8 gap-y-2">
               <Total name="Sales today" sales={today} />
               <Total name="Sales in December" sales={month} />
            </div>
            <MonthGrowth data={data} className="mt-3 min-h-32 flex-1" />
         </Tile>

         <Tile className="xl:col-span-4">
            <TileTitle>Best offers this month</TileTitle>
            <ul className="mt-2 flex flex-1 flex-col justify-between gap-1.5">
               {bestOffers(data)
                  .slice(0, 4)
                  .map((offer) => (
                     <OfferRow
                        key={offer.title}
                        offer={offer}
                        hasSpark={false}
                     />
                  ))}
            </ul>
         </Tile>
         <Tile className="xl:col-span-3">
            <TileTitle
               aside={
                  <Trend
                     now={times.at(-1) ?? 0}
                     before={times[6]}
                     lessIsBetter
                  />
               }
            >
               Order to document
            </TileTitle>
            <p className="mt-1 text-3xl font-semibold tracking-tight">
               {duration(times.at(-1) ?? 0)}
            </p>
            <Columns
               caption="Time from order to document, last 14 days"
               className="mt-3 min-h-20 flex-1"
               columns={times.map((minutes, i) => ({
                  key: `${NOW.getDate() - times.length + 1 + i} December`,
                  value: minutes,
                  text: duration(minutes),
                  isStrong: i === times.length - 1,
               }))}
            />
         </Tile>
      </Board>
   );
}

function Total({
   name,
   sales,
}: {
   name: string;
   sales: ReturnType<typeof salesOf>;
}) {
   return (
      <div>
         <h2 className="text-sm font-medium">{name}</h2>
         <p className="mt-1 flex items-center gap-2">
            <span className="text-3xl font-semibold tracking-tight">
               {roughMoney(sales.revenue)}
            </span>
            <Trend now={sales.revenue} before={sales.before.revenue} />
         </p>
      </div>
   );
}

const VISIBLE = 9;

function Waiting({ data }: { data: HomeData }) {
   const [kind, setKind] = useState<Task['kind'] | null>(null);
   const groups = groupsOf(data);
   const tasks = groups
      .flatMap((group) => (!kind || group.kind === kind ? group.tasks : []))
      .toSorted((a, b) => +a.placedAt - +b.placedAt);

   return (
      <Tile className="p-0 xl:col-span-5 xl:row-span-3">
         <div className="p-4 pb-3">
            <TileTitle aside={<SyncLine data={data} />}>Waiting longest</TileTitle>
            <p className="mt-1 text-4xl font-semibold tracking-tight">
               {plural(data.tasks.length, 'order')}
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
               {groups.map((group) => (
                  <button
                     key={group.kind}
                     type="button"
                     aria-pressed={kind === group.kind}
                     onClick={() =>
                        setKind(kind === group.kind ? null : group.kind)
                     }
                     className={cn(
                        'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50',
                        kind === group.kind &&
                           'border-foreground bg-foreground text-background hover:bg-foreground/85',
                     )}
                  >
                     {kindMeta[group.kind].name}
                     <span className="font-semibold tabular-nums">
                        {group.tasks.length}
                     </span>
                  </button>
               ))}
            </div>
         </div>
         {tasks.length ? (
            <ul className="flex flex-1 flex-col divide-y border-t">
               {tasks.slice(0, VISIBLE).map((task) => (
                  <Row key={task.id} task={task} />
               ))}
            </ul>
         ) : (
            <div className="flex-1 border-t p-4">
               <AllClear tone="todo" />
               <DoneToday data={data} className="mt-5" />
            </div>
         )}
         <div className="flex items-center justify-between border-t py-2 pr-2 pl-4 text-sm text-muted-foreground">
            {tasks.length > VISIBLE
               ? `${tasks.length - VISIBLE} more`
               : `${data.today.recorded} documents recorded today`}
            <Go href="/orders/pending">All pending orders</Go>
         </div>
      </Tile>
   );
}

function Row({ task }: { task: Task }) {
   const waited = NOW.getTime() - task.placedAt.getTime();

   return (
      <li className="flex max-h-14 flex-1">
         <Link
            href={kindMeta[task.kind].href}
            className="group flex min-w-0 flex-1 items-center gap-3 px-4 py-1.5 text-sm outline-none hover:bg-muted focus-visible:bg-muted"
         >
            <KindIcon kind={task.kind} />
            <span className="min-w-0 flex-1 truncate">
               <span className="font-medium">{task.buyer}</span>{' '}
               <span className="text-muted-foreground">
                  {task.note ?? task.items}
               </span>
            </span>
            <span
               className={cn(
                  'text-muted-foreground tabular-nums',
                  waited > 24 * 60 * 60 * 1000 &&
                     'font-medium text-red-700 dark:text-red-400',
               )}
            >
               {age(task.placedAt)}
            </span>
            <ArrowRightIcon
               aria-hidden
               className="size-4 opacity-40 group-hover:opacity-100"
            />
         </Link>
      </li>
   );
}
