'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';
import type { HomeData, Period } from '../demo-home';
import { bestOffers, salesOf } from '../demo-home';
import {
   AllClear,
   Board,
   NumberTile,
   OfferRow,
   SalesColumns,
   SignalRow,
   Tile,
   TileTitle,
   TopBar,
   Trend,
   duration,
} from '../parts';
import { plural, roughMoney } from '../shared';
import type { Tone } from '../signals';
import {
   TONES,
   clearTint,
   signalsOf,
   toneMeta,
   totalOfSignals,
   withTone,
} from '../signals';

const SPANS: Record<Tone, string> = {
   wrong: 'xl:col-span-3',
   missing: 'xl:col-span-4',
   todo: 'xl:col-span-5',
};

const each = ({ revenue, orders }: { revenue: number; orders: number }) =>
   revenue / Math.max(1, orders);

/** Wrong, missing and to do on top, then everything that sells. */
export function B01Answers({ data }: { data: HomeData }) {
   const [period, setPeriod] = useState<Period>('today');
   const signals = signalsOf(data);
   const sales = salesOf(data, period);
   const time = data.recordingTimes.at(-1) ?? 0;

   return (
      <Board
         head={<TopBar data={data} period={period} onPeriod={setPeriod} />}
         className="xl:grid-rows-[auto_minmax(19rem,1fr)_auto]"
      >
         {TONES.map((tone) => {
            const own = withTone(signals, tone);
            const total = totalOfSignals(own);

            return (
               <Tile key={tone} className={SPANS[tone]}>
                  <TileTitle
                     aside={
                        <span
                           className={cn(
                              'min-w-7 rounded-md px-2 py-0.5 text-center text-sm font-semibold tabular-nums',
                              total ? toneMeta[tone].tint : clearTint,
                           )}
                        >
                           {total}
                        </span>
                     }
                  >
                     {toneMeta[tone].name}
                  </TileTitle>
                  <div
                     className={cn(
                        'mt-2 grid content-start gap-x-6',
                        tone === 'todo' && 'sm:grid-cols-2',
                     )}
                  >
                     {own.map((signal) => (
                        <SignalRow key={signal.id} signal={signal} isCompact />
                     ))}
                     {own.length ? null : <AllClear tone={tone} />}
                  </div>
               </Tile>
            );
         })}

         <Tile className="xl:col-span-7">
            <TileTitle
               aside={
                  <span className="text-sm text-muted-foreground">
                     {plural(sales.orders, 'order')}
                  </span>
               }
            >
               Sales
            </TileTitle>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
               <span className="text-4xl font-semibold tracking-tight">
                  {roughMoney(sales.revenue)}
               </span>
               <Trend now={sales.revenue} before={sales.before.revenue} />
               <span className="text-sm text-muted-foreground">
                  against {sales.since}
               </span>
            </div>
            <SalesColumns
               sales={sales}
               period={period}
               className="mt-4 min-h-36 flex-1"
            />
         </Tile>

         <Tile className="xl:col-span-5">
            <TileTitle>Best offers</TileTitle>
            <ul className="mt-3 flex flex-1 flex-col justify-between gap-2">
               {bestOffers(data, period)
                  .slice(0, 5)
                  .map((offer) => (
                     <OfferRow key={offer.title} offer={offer} />
                  ))}
            </ul>
         </Tile>

         <NumberTile
            title="Average order"
            value={roughMoney(each(sales))}
            className="xl:col-span-3"
         >
            <Trend now={each(sales)} before={each(sales.before)} /> against{' '}
            {sales.since}
         </NumberTile>
         <NumberTile
            title="Order to document"
            value={duration(time)}
            className="xl:col-span-3"
         >
            <Trend now={time} before={data.recordingTimes[6]} lessIsBetter />{' '}
            against last Wednesday
         </NumberTile>
         <NumberTile
            title="On the way"
            value={data.onTheWay}
            className="xl:col-span-3"
         >
            {data.today.sent} left and {data.deliveredToday} arrived today
         </NumberTile>
         <NumberTile
            title="Refunded this month"
            value={roughMoney(data.refunds.amount)}
            className="xl:col-span-3"
         >
            {plural(data.refunds.orders, 'order')} of{' '}
            {salesOf(data, 'month').orders}
         </NumberTile>
      </Board>
   );
}
