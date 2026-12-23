'use client';

import { ArrowRightIcon } from '@phosphor-icons/react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import type { HomeData } from '../demo-home';
import { bestOffers, salesOf, tasksOf } from '../demo-home';
import {
   Board,
   Deliveries,
   MonthByShop,
   MonthGrowth,
   OfferRow,
   SalesColumns,
   SignalRow,
   Tile,
   TileTitle,
   Trend,
} from '../parts';
import { SyncLine, age, roughMoney } from '../shared';
import type { Signal } from '../signals';
import { clearTint, signalsOf, toneMeta } from '../signals';

/** The way of an order across the top, with each problem where it stops it. */
export function B10Way({ data }: { data: HomeData }) {
   const signals = signalsOf(data);
   const pick = (...ids: Array<string>) =>
      signals.filter(({ id }) => ids.includes(id));
   const toRecord = tasksOf(data, 'receipt', 'invoice', 'unlinked');
   const toSend = tasksOf(data, 'send');
   const { today } = data;
   const month = salesOf(data, 'month');
   const stock = pick('sold-out', 'low');

   return (
      <Board className="[--ink:var(--color-teal-600)] xl:grid-rows-[auto_minmax(12rem,1fr)_minmax(12rem,1fr)] dark:[--ink:var(--color-teal-400)]">
         <Tile className="p-0 xl:col-span-12">
            <div className="flex items-center justify-between gap-4 px-5 pt-4">
               <h1 className="text-sm font-medium">Orders on their way</h1>
               <SyncLine data={data} />
            </div>
            <ol className="grid sm:grid-cols-2 xl:grid-cols-4">
               <Stage
                  name="Came in today"
                  value={today.orders}
                  detail={roughMoney(today.revenue)}
                  stops={pick('sync', 'failure')}
                  clear="All of them saved"
               />
               <Stage
                  name="Waiting for a document"
                  value={toRecord.length}
                  detail={
                     toRecord.length
                        ? `oldest ${age(toRecord[0].placedAt)}`
                        : `${today.recorded} done today`
                  }
                  stops={pick('receipt', 'invoice', 'unlinked')}
                  clear="Nothing to record"
               />
               <Stage
                  name="Waiting for a parcel"
                  value={toSend.length}
                  detail={
                     toSend.length
                        ? `oldest ${age(toSend[0].placedAt)}`
                        : `${today.sent} sent today`
                  }
                  stops={pick('send')}
                  clear="Nothing to send"
               />
               <Stage
                  name="On the way"
                  value={data.onTheWay}
                  detail={`${data.deliveredToday} arrived today`}
                  stops={pick('refund')}
                  clear="No refunds to confirm"
               />
            </ol>
         </Tile>

         <Tile className="xl:col-span-5">
            <TileTitle
               aside={
                  <Trend now={today.revenue} before={data.weekAgo.revenue} />
               }
            >
               Sales today
            </TileTitle>
            <p className="mt-1 text-3xl font-semibold tracking-tight">
               {roughMoney(today.revenue)}
            </p>
            <SalesColumns
               sales={salesOf(data, 'today')}
               period="today"
               className="mt-3 min-h-20 flex-1"
            />
         </Tile>
         <Tile className="xl:col-span-4 xl:row-span-2">
            <TileTitle>Best offers this month</TileTitle>
            <ul className="mt-3 flex flex-1 flex-col justify-between gap-2">
               {bestOffers(data)
                  .slice(0, 5)
                  .map((offer) => (
                     <OfferRow key={offer.title} offer={offer} isTall />
                  ))}
            </ul>
            {stock.length ? (
               <div className="mt-3 border-t pt-2">
                  {stock.map((signal) => (
                     <SignalRow key={signal.id} signal={signal} />
                  ))}
               </div>
            ) : null}
         </Tile>
         <Tile className="xl:col-span-3">
            <MonthByShop data={data} />
         </Tile>
         <Tile className="xl:col-span-5">
            <TileTitle
               aside={<Trend now={month.revenue} before={month.before.revenue} />}
            >
               December against November
            </TileTitle>
            <MonthGrowth data={data} className="mt-2 min-h-28 flex-1" />
         </Tile>
         <Tile className="xl:col-span-3">
            <TileTitle>How orders leave</TileTitle>
            <div className="mt-2 flex flex-1 flex-col">
               <Deliveries data={data} />
            </div>
         </Tile>
      </Board>
   );
}

function Stage({
   name,
   value,
   detail,
   stops,
   clear,
}: {
   name: string;
   value: number;
   detail: string;
   stops: Array<Signal>;
   clear: string;
}) {
   return (
      <li className="relative flex flex-col gap-3 px-5 py-4 not-first:border-l">
         <div>
            <h2 className="text-sm text-muted-foreground">{name}</h2>
            <p className="flex items-baseline gap-2">
               <span className="text-4xl font-semibold tracking-tight">
                  {value}
               </span>
               <span className="text-sm text-muted-foreground">{detail}</span>
            </p>
         </div>
         <ul className="flex flex-wrap gap-1.5">
            {stops.map(({ id, icon: Sign, tone, count, short, detail: more, href }) => (
               <li key={id}>
                  <Link
                     href={href}
                     title={more}
                     className={cn(
                        'group inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm font-medium outline-none hover:brightness-95 focus-visible:ring-3 focus-visible:ring-ring/50',
                        toneMeta[tone].tint,
                     )}
                  >
                     <Sign aria-hidden className="size-4" />
                     {short}
                     <span className="tabular-nums">{count}</span>
                  </Link>
               </li>
            ))}
            {stops.length ? null : (
               <li
                  className={cn(
                     'rounded-md px-2 py-1 text-sm font-medium',
                     clearTint,
                  )}
               >
                  {clear}
               </li>
            )}
         </ul>
         <span
            aria-hidden
            className="absolute top-6 -right-3 z-10 hidden size-6 items-center justify-center rounded-full border bg-background xl:flex xl:in-[li:last-child]:hidden"
         >
            <ArrowRightIcon className="size-3" />
         </span>
      </li>
   );
}
