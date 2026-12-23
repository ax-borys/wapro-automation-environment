'use client';

import type { HomeData } from '../demo-home';
import { bestOffers, salesOf } from '../demo-home';
import {
   AllClear,
   Board,
   DoneToday,
   MonthGrowth,
   NumberTile,
   OfferRow,
   SalesColumns,
   SignalRow,
   Tile,
   TileTitle,
   Trend,
   duration,
} from '../parts';
import { Go, SyncLine, plural, roughMoney } from '../shared';
import {
   TONES,
   signalsOf,
   toneMeta,
   totalOfSignals,
   withTone,
} from '../signals';

/** A dark column that never leaves the screen, with the sales beside it. */
export function B02Control({ data }: { data: HomeData }) {
   const sales = salesOf(data, 'today');
   const month = salesOf(data, 'month');
   const times = data.recordingTimes;

   return (
      <Board className="xl:grid-rows-[auto_minmax(14rem,1.4fr)_minmax(11rem,1fr)]">
         <Control data={data} />

         <NumberTile
            title="Sales today"
            value={roughMoney(sales.revenue)}
            className="xl:col-span-3"
         >
            <Trend now={sales.revenue} before={sales.before.revenue} /> against{' '}
            {sales.since}
         </NumberTile>
         <NumberTile
            title="Orders today"
            value={sales.orders}
            className="xl:col-span-2"
         >
            {roughMoney(sales.revenue / Math.max(1, sales.orders))} each
         </NumberTile>
         <NumberTile
            title="Order to document"
            value={duration(times.at(-1) ?? 0)}
            className="xl:col-span-2"
         >
            <Trend now={times.at(-1) ?? 0} before={times[6]} lessIsBetter />
         </NumberTile>
         <NumberTile
            title="On the way"
            value={data.onTheWay}
            className="xl:col-span-2"
         >
            {data.deliveredToday} arrived today
         </NumberTile>

         <Tile className="xl:col-span-5">
            <TileTitle
               aside={<Trend now={month.revenue} before={month.before.revenue} />}
            >
               December against November
            </TileTitle>
            <MonthGrowth data={data} className="mt-3 flex-1" />
         </Tile>
         <Tile className="xl:col-span-4 xl:row-span-2">
            <TileTitle
               aside={
                  <span className="text-sm text-muted-foreground">
                     sold this month
                  </span>
               }
            >
               Best offers
            </TileTitle>
            <ul className="mt-3 flex flex-1 flex-col justify-between gap-3">
               {bestOffers(data)
                  .slice(0, 7)
                  .map((offer) => (
                     <OfferRow key={offer.title} offer={offer} isTall />
                  ))}
            </ul>
         </Tile>
         <Tile className="xl:col-span-5">
            <TileTitle>Sales by hour, today</TileTitle>
            <SalesColumns
               sales={sales}
               period="today"
               className="mt-3 min-h-24 flex-1"
            />
         </Tile>
      </Board>
   );
}

function Control({ data }: { data: HomeData }) {
   const signals = signalsOf(data);
   const total = totalOfSignals(signals);
   const receipts = signals.find(({ id }) => id === 'receipt')?.count;

   return (
      <Tile className="dark border-transparent bg-neutral-950 text-white dark:bg-neutral-900 xl:col-span-3 xl:row-span-3">
         <h1 className="text-sm font-medium">
            {total ? 'Need your attention' : 'All clear'}
         </h1>
         <div className="mt-1 flex items-end justify-between gap-3">
            <p className="text-6xl font-semibold tracking-tight">{total}</p>
            <SyncLine data={data} className="pb-1.5 text-xs text-white/70" />
         </div>
         <div className="mt-4 flex flex-1 flex-col gap-3">
            {TONES.map((tone) => {
               const own = withTone(signals, tone);

               return (
                  <section key={tone} className="border-t border-white/15 pt-3">
                     <h2 className="mb-1 text-xs font-medium text-white/70">
                        {toneMeta[tone].name}
                     </h2>
                     {own.map((signal) => (
                        <SignalRow key={signal.id} signal={signal} isCompact />
                     ))}
                     {own.length ? null : (
                        <AllClear tone={tone} className="py-1" />
                     )}
                  </section>
               );
            })}
         </div>
         {receipts ? (
            <Go
               href="/orders/pending"
               variant="default"
               size="default"
               className="mt-3 justify-between"
            >
               {plural(receipts, 'receipt')} to record
            </Go>
         ) : (
            <DoneToday data={data} className="mt-3" />
         )}
      </Tile>
   );
}
