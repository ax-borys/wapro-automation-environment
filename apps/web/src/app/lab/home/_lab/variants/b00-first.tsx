'use client';

import Link from 'next/link';
import { cn } from '@/lib/utils';
import { Columns, Growth, Meter } from '../charts';
import type { HomeData } from '../demo-home';
import { addUp, groupsOf, monthsOf } from '../demo-home';
import {
   Change,
   Go,
   KindIcon,
   LateAlert,
   SyncLine,
   age,
   kindMeta,
   plural,
   roughMoney,
} from '../shared';

/** Tiles of different sizes: the bigger, the more it matters. */
export function B00First({ data }: { data: HomeData }) {
   const { today, weekAgo, hours, offers } = data;
   const { current, previous, now, before } = monthsOf(data);

   return (
      <div className="flex flex-col gap-3 p-4">
         <LateAlert data={data} />
         <div className="grid auto-rows-[minmax(9.5rem,auto)] grid-cols-2 gap-3 lg:grid-cols-6">
            <Work data={data} />

            <Tile className="col-span-2 lg:col-span-2">
               <Title>Sold today</Title>
               <p className="mt-1 text-4xl font-semibold tracking-tight">
                  {roughMoney(today.revenue)}
               </p>
               <Change
                  now={today.revenue}
                  before={weekAgo.revenue}
                  since="last Wednesday"
                  className="mt-auto"
               />
            </Tile>
            <Tile>
               <Title>Orders</Title>
               <p className="mt-1 text-4xl font-semibold tracking-tight">
                  {today.orders}
               </p>
               <p className="mt-auto text-sm text-muted-foreground">
                  {roughMoney(today.revenue / Math.max(1, today.orders))} each
               </p>
            </Tile>
            <Tile>
               <Title>On the way</Title>
               <p className="mt-1 text-4xl font-semibold tracking-tight">
                  {data.onTheWay}
               </p>
               <p className="mt-auto text-sm text-muted-foreground">
                  {today.sent} left today
               </p>
            </Tile>

            <Tile className="col-span-2 lg:col-span-4">
               <Title>Orders by hour, today</Title>
               <div className="mt-auto pt-4">
                  <Columns
                     caption="Orders placed today, by the hour"
                     className="h-28"
                     columns={hours.map(({ hour, placed }) => ({
                        key: `${hour}:00–${hour + 1}:00`,
                        value: placed,
                        text: plural(placed, 'order'),
                        label: hour % 6 ? undefined : `${hour}:00`,
                        isStrong: hour === 14,
                     }))}
                  />
               </div>
            </Tile>

            <Tile className="col-span-2 lg:col-span-4 lg:row-span-2">
               <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <Title>December so far</Title>
                  <Change
                     now={now.revenue}
                     before={before.revenue}
                     since="1–23 November"
                  />
               </div>
               <Growth
                  className="mt-4 flex-1"
                  caption="Sales added up day by day"
                  current={addUp(current.map((d) => d.revenue))}
                  previous={addUp(previous.map((d) => d.revenue))}
                  names={{ current: 'December', previous: 'November' }}
                  labelOf={(i) => (i ? `Days 1–${i + 1}` : 'Day 1')}
                  format={roughMoney}
               />
            </Tile>
            <Tile className="col-span-2 lg:row-span-2">
               <Title>Best sellers this month</Title>
               <ul className="mt-4 flex flex-1 flex-col justify-between gap-3">
                  {offers.slice(0, 5).map(({ title, units, stock }) => (
                     <li key={title} className="text-sm">
                        <span className="flex gap-3">
                           <span className="min-w-0 flex-1 truncate" title={title}>
                              {title}
                           </span>
                           <span className="font-medium tabular-nums">
                              {units}
                           </span>
                        </span>
                        <Meter
                           className="mt-1.5"
                           value={units}
                           max={offers[0].units}
                           label={`${title}, sold`}
                        />
                        {stock < 10 ? (
                           <span className="mt-1 block text-xs text-amber-700 dark:text-amber-300">
                              {stock ? `Only ${stock} left in stock` : 'Out of stock'}
                           </span>
                        ) : null}
                     </li>
                  ))}
               </ul>
            </Tile>
         </div>
      </div>
   );
}

/** The one dark tile: what staff came for. */
function Work({ data }: { data: HomeData }) {
   const groups = groupsOf(data);

   return (
      <section className="col-span-2 flex flex-col rounded-xl bg-foreground p-5 text-background lg:row-span-2">
         <div className="flex justify-between gap-4">
            <h1 className="text-sm">Waiting for you</h1>
            <SyncLine data={data} className="text-background/70" />
         </div>
         <p className="mt-1 text-6xl font-semibold tracking-tight">
            {data.tasks.length}
         </p>
         {groups.length ? (
            <>
               <ul className="my-5 flex flex-col">
                  {groups.map(({ kind, tasks, oldest }) => (
                     <li key={kind}>
                        <Link
                           href={kindMeta[kind].href}
                           className="-mx-2 flex items-center gap-3 rounded-md px-2 py-1.5 text-sm outline-none hover:bg-background/15 focus-visible:ring-3 focus-visible:ring-ring"
                        >
                           <KindIcon kind={kind} className="text-background/70" />
                           <span className="flex-1">{kindMeta[kind].name}</span>
                           <span className="text-background/70 tabular-nums">
                              {age(oldest)}
                           </span>
                           <span className="w-6 text-right font-medium tabular-nums">
                              {tasks.length}
                           </span>
                        </Link>
                     </li>
                  ))}
               </ul>
               <Go
                  href="/orders/pending"
                  variant="secondary"
                  size="default"
                  className="mt-auto justify-between"
               >
                  Open pending orders
               </Go>
            </>
         ) : (
            <p className="mt-3 text-sm text-background/70">
               Every order has its document and its parcel.
            </p>
         )}
      </section>
   );
}

const Tile = ({ className, ...props }: React.ComponentProps<'section'>) => (
   <section
      className={cn('flex flex-col rounded-xl border p-5', className)}
      {...props}
   />
);

const Title = ({ children }: { children: string }) => (
   <h2 className="text-sm text-muted-foreground">{children}</h2>
);
