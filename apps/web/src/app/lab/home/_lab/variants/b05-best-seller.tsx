'use client';

import { useState } from 'react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { Columns, Spark } from '../charts';
import type { HomeData, Offer } from '../demo-home';
import { bestOffers, salesOf } from '../demo-home';
import {
   AllClear,
   Board,
   MonthByShop,
   OfferPicture,
   SalesColumns,
   SignalRow,
   StockNote,
   Tile,
   TileTitle,
   Trend,
   duration,
} from '../parts';
import { SyncLine, plural, roughMoney } from '../shared';
import { TONES, signalsOf, toneMeta, withTone } from '../signals';

type By = 'units' | 'revenue';

const valueOf = (offer: Offer, by: By) =>
   by === 'units' ? String(offer.units) : roughMoney(offer.revenue);

/** The offers that earn the most, shown like products on a shelf. */
export function B05BestSeller({ data }: { data: HomeData }) {
   const [by, setBy] = useState<By>('units');
   const [first, ...rest] = bestOffers(data, 'month', by);
   const signals = signalsOf(data);
   const today = salesOf(data, 'today');

   return (
      <Board className="xl:grid-rows-[minmax(10rem,1fr)_minmax(10rem,1fr)_minmax(12rem,1.1fr)]">
         <Tile className="overflow-hidden p-0 xl:col-span-5 xl:row-span-2">
            <div className="flex items-center justify-between gap-3 p-4 pb-3">
               <h1 className="text-sm font-medium">Best offers in December</h1>
               <Tabs value={by} onValueChange={(value) =>
                     setBy(value === 'units' ? 'units' : 'revenue')
                  }>
                  <TabsList aria-label="Order offers by" className="h-8!">
                     <TabsTrigger value="units">Sold</TabsTrigger>
                     <TabsTrigger value="revenue">Earned</TabsTrigger>
                  </TabsList>
               </Tabs>
            </div>
            <div className="flex flex-1 flex-col gap-4 px-4 pb-4">
               <OfferPicture
                  look={first.look}
                  className="min-h-28 w-full flex-1 [&>svg]:size-20"
               />
               <div>
                  <p className="font-medium">{first.title}</p>
                  <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                     <span className="text-5xl font-semibold tracking-tight">
                        {valueOf(first, by)}
                     </span>
                     <span className="text-sm text-muted-foreground">
                        {by === 'units'
                           ? `sold, ${roughMoney(first.revenue)}`
                           : `from ${first.units} sold`}
                     </span>
                     <Trend now={first.units} before={first.unitsBefore} />
                     <StockNote offer={first} />
                  </div>
               </div>
               <Columns
                  caption={`${first.title}, sold by day`}
                  className="h-20"
                  columns={first.daily.map((units, day) => ({
                     key: `${day + 1} December`,
                     value: units,
                     text: `${units} sold`,
                     label: day % 5 ? undefined : String(day + 1),
                     isStrong: day === first.daily.length - 1,
                  }))}
               />
            </div>
         </Tile>

         {rest.slice(0, 2).map((offer, i) => (
            <Runner key={offer.title} offer={offer} by={by} place={i + 2} />
         ))}

         <Tile className="xl:col-span-3 xl:row-span-3">
            <TileTitle aside={<SyncLine data={data} />}>Now</TileTitle>
            <div className="mt-2 flex flex-1 flex-col justify-evenly gap-2">
               {TONES.map((tone) => {
                  const own = withTone(signals, tone);

                  return (
                     <section key={tone}>
                        <h3 className="mb-1 flex items-center gap-2 text-xs font-medium text-muted-foreground">
                           <span
                              aria-hidden
                              className={cn(
                                 'size-2 rounded-full',
                                 own.length ? toneMeta[tone].dot : 'bg-green-600',
                              )}
                           />
                           {toneMeta[tone].name}
                        </h3>
                        {own.map((signal) => (
                           <SignalRow key={signal.id} signal={signal} isCompact />
                        ))}
                        {own.length ? null : <AllClear tone={tone} />}
                     </section>
                  );
               })}
            </div>
            <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-1.5 border-t pt-3 text-sm [&_dd]:text-right [&_dd]:font-medium [&_dd]:tabular-nums [&_dt]:text-muted-foreground">
               <dt>Average order</dt>
               <dd>{roughMoney(today.revenue / Math.max(1, today.orders))}</dd>
               <dt>Order to document</dt>
               <dd>{duration(data.recordingTimes.at(-1) ?? 0)}</dd>
               <dt>On the way</dt>
               <dd>{data.onTheWay}</dd>
            </dl>
         </Tile>

         {rest.slice(2, 4).map((offer, i) => (
            <Runner key={offer.title} offer={offer} by={by} place={i + 4} />
         ))}

         <Tile className="xl:col-span-6">
            <TileTitle
               aside={
                  <span className="text-sm text-muted-foreground">
                     {plural(today.orders, 'order')}
                  </span>
               }
            >
               Sales today
            </TileTitle>
            <div className="flex flex-1 gap-6">
               <div className="flex flex-col">
                  <p className="mt-1 text-4xl font-semibold tracking-tight whitespace-nowrap">
                     {roughMoney(today.revenue)}
                  </p>
                  <p className="mt-2 text-sm text-muted-foreground">
                     <Trend now={today.revenue} before={today.before.revenue} />{' '}
                     against {today.since}
                  </p>
               </div>
               <SalesColumns
                  sales={today}
                  period="today"
                  className="h-auto min-h-24 min-w-0 flex-1"
               />
            </div>
         </Tile>
         <Tile className="xl:col-span-3">
            <MonthByShop data={data} />
         </Tile>
      </Board>
   );
}

function Runner({
   offer,
   by,
   place,
}: {
   offer: Offer;
   by: By;
   place: number;
}) {
   return (
      <Tile className="col-span-1 xl:col-span-2">
         <div className="flex items-start justify-between gap-2">
            <OfferPicture look={offer.look} className="size-12" />
            <span className="text-sm text-muted-foreground tabular-nums">
               {place}.
            </span>
         </div>
         <p
            className="mt-2 line-clamp-2 text-sm leading-snug font-medium"
            title={offer.title}
         >
            {offer.title}
         </p>
         <div className="mt-auto flex items-end justify-between gap-2 pt-2">
            <span className="text-2xl font-semibold tracking-tight whitespace-nowrap">
               {valueOf(offer, by)}
            </span>
            {by === 'units' ? (
               <Spark values={offer.daily.slice(-14)} className="w-14" />
            ) : null}
         </div>
         <div className="mt-1 flex min-h-5 flex-wrap items-center gap-1.5">
            <Trend now={offer.units} before={offer.unitsBefore} />
            <StockNote offer={offer} />
         </div>
      </Tile>
   );
}
