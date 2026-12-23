'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';
import { Heat, Spark } from '../charts';
import type { HomeData, Offer, Period } from '../demo-home';
import { bestOffers, salesOf } from '../demo-home';
import {
   AllClear,
   Board,
   Deliveries,
   OfferPicture,
   SalesColumns,
   SignalRow,
   StockNote,
   Tile,
   TileTitle,
   TopBar,
   Trend,
   duration,
} from '../parts';
import { plural, roughMoney } from '../shared';
import { TONES, signalsOf, withTone } from '../signals';

const Cell = ({ className, ...props }: React.ComponentProps<typeof Tile>) => (
   <Tile className={cn('rounded-none border-0', className)} {...props} />
);

/** One sheet split by hairlines. The most numbers without looking crowded. */
export function B08Seamless({ data }: { data: HomeData }) {
   const [period, setPeriod] = useState<Period>('today');
   const signals = signalsOf(data);
   const sales = salesOf(data, period);
   const average = sales.revenue / Math.max(1, sales.orders);
   const averageBefore = sales.before.revenue / Math.max(1, sales.before.orders);
   const times = data.recordingTimes;

   return (
      <Board
         head={<TopBar data={data} period={period} onPeriod={setPeriod} />}
         className="gap-px overflow-hidden rounded-xl border bg-border xl:grid-rows-[auto_minmax(15rem,1.2fr)_minmax(13rem,1fr)]"
      >
         <Number name="Sales" value={roughMoney(sales.revenue)}>
            <Trend now={sales.revenue} before={sales.before.revenue} />
         </Number>
         <Number name="Orders" value={sales.orders}>
            <Trend now={sales.orders} before={sales.before.orders} />
         </Number>
         <Number name="Average order" value={roughMoney(average)}>
            <Trend now={average} before={averageBefore} />
         </Number>
         <Number name="Order to document" value={duration(times.at(-1) ?? 0)}>
            <Trend now={times.at(-1) ?? 0} before={times[6]} lessIsBetter />
         </Number>
         <Number name="On the way" value={data.onTheWay} />
         <Number
            name="Refunded in December"
            value={roughMoney(data.refunds.amount)}
         />

         <Cell className="xl:col-span-5">
            <TileTitle>Needs attention</TileTitle>
            <div className="mt-1 grid flex-1 items-center gap-x-6 sm:grid-cols-2">
               {TONES.map((tone) => {
                  const own = withTone(signals, tone);

                  return own.length ? (
                     own.map((signal) => (
                        <SignalRow key={signal.id} signal={signal} isCompact />
                     ))
                  ) : (
                     <AllClear key={tone} tone={tone} />
                  );
               })}
            </div>
         </Cell>
         <Cell className="xl:col-span-7">
            <TileTitle>Best offers</TileTitle>
            <OfferTable offers={bestOffers(data, period).slice(0, 6)} />
         </Cell>

         <Cell className="xl:col-span-5">
            <TileTitle
               aside={
                  <span className="text-sm text-muted-foreground">
                     against {sales.since}
                  </span>
               }
            >
               Sales
            </TileTitle>
            <SalesColumns
               sales={sales}
               period={period}
               className="mt-3 min-h-28 flex-1"
            />
         </Cell>
         <Cell className="xl:col-span-4">
            <TileTitle>When buyers order</TileTitle>
            <Heat rhythm={data.rhythm} from={7} className="mt-2 flex-1" />
         </Cell>
         <Cell className="xl:col-span-3">
            <TileTitle>How orders leave</TileTitle>
            <div className="mt-2 flex flex-1 flex-col">
               <Deliveries data={data} />
            </div>
         </Cell>
      </Board>
   );
}

function Number({
   name,
   value,
   children,
}: {
   name: string;
   value: React.ReactNode;
   children?: React.ReactNode;
}) {
   return (
      <Cell className="col-span-1 xl:col-span-2">
         <h2 className="truncate text-xs text-muted-foreground">{name}</h2>
         <p className="mt-1 flex flex-wrap items-center gap-x-2">
            <span className="text-xl font-semibold tracking-tight whitespace-nowrap">
               {value}
            </span>
            {children}
         </p>
      </Cell>
   );
}

function OfferTable({ offers }: { offers: Array<Offer> }) {
   return (
      <table className="mt-1 w-full flex-1 text-sm [&_td]:py-0.5 [&_td]:pl-3 [&_th]:pl-3">
         <thead className="text-xs text-muted-foreground">
            <tr className="[&>th]:pb-1 [&>th]:text-right [&>th]:font-normal">
               <th className="pl-0! text-left!">Offer</th>
               <th>Sold</th>
               <th>Earned</th>
               <th className="hidden sm:table-cell">Month</th>
               <th className="hidden md:table-cell">14 days</th>
               <th>In stock</th>
            </tr>
         </thead>
         <tbody className="divide-y">
            {offers.map((offer) => (
               <tr key={offer.title}>
                  <td className="w-full max-w-0 pl-0!">
                     <span className="flex items-center gap-2.5">
                        <OfferPicture
                           look={offer.look}
                           className="size-7 rounded-md"
                        />
                        <span className="truncate" title={offer.title}>
                           {offer.title}
                        </span>
                     </span>
                  </td>
                  <td className="text-right font-semibold tabular-nums">
                     {offer.units}
                  </td>
                  <td className="text-right whitespace-nowrap tabular-nums">
                     {roughMoney(offer.revenue)}
                  </td>
                  <td className="hidden text-right sm:table-cell">
                     <Trend
                        now={offer.daily.reduce((a, b) => a + b, 0)}
                        before={offer.unitsBefore}
                     />
                  </td>
                  <td className="hidden md:table-cell">
                     <Spark
                        values={offer.daily.slice(-14)}
                        className="ml-auto h-5"
                     />
                  </td>
                  <td className="text-right whitespace-nowrap tabular-nums">
                     {offer.daysLeft !== null && offer.daysLeft < 5 ? (
                        <StockNote offer={offer} />
                     ) : (
                        plural(offer.stock, 'pc')
                     )}
                  </td>
               </tr>
            ))}
         </tbody>
      </table>
   );
}
