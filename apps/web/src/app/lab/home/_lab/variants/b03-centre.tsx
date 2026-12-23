'use client';

import { Heat } from '../charts';
import type { HomeData, Offer } from '../demo-home';
import { bestOffers, salesOf } from '../demo-home';
import {
   AllClear,
   Board,
   DoneToday,
   MonthByShop,
   MonthGrowth,
   OfferPicture,
   SignalRow,
   StockNote,
   Tile,
   TileTitle,
   Trend,
} from '../parts';
import { SyncLine, plural, roughMoney } from '../shared';
import { TONES, signalsOf, toneMeta, withTone } from '../signals';

/** Sales in the middle, trouble on the left, what earns it on the right. */
export function B03Centre({ data }: { data: HomeData }) {
   const signals = signalsOf(data);
   const today = salesOf(data, 'today');
   const [first, ...rest] = bestOffers(data).slice(0, 5);

   return (
      <Board className="[--ink:var(--color-blue-600)] xl:grid-rows-[minmax(20rem,1.5fr)_minmax(13rem,1fr)] dark:[--ink:var(--color-blue-400)]">
         <div className="col-span-2 flex flex-col gap-3 xl:col-span-3 xl:row-span-2">
            {TONES.map((tone) => {
               const own = withTone(signals, tone);

               return (
                  <Tile key={tone} className="last:flex-1">
                     <TileTitle
                        aside={
                           <span
                              aria-hidden
                              className={`size-2 rounded-full ${own.length ? toneMeta[tone].dot : 'bg-green-600'}`}
                           />
                        }
                     >
                        {toneMeta[tone].name}
                     </TileTitle>
                     <div className="mt-1.5 flex flex-1 flex-col justify-evenly">
                        {own.map((signal) => (
                           <SignalRow key={signal.id} signal={signal} isCompact />
                        ))}
                        {own.length ? null : <AllClear tone={tone} />}
                        {tone === 'todo' && !own.length ? (
                           <DoneToday data={data} />
                        ) : null}
                     </div>
                  </Tile>
               );
            })}
         </div>

         <Tile className="p-5 xl:col-span-6">
            <TileTitle aside={<SyncLine data={data} />}>Sales today</TileTitle>
            <p className="mt-1 text-6xl font-semibold tracking-tight">
               {roughMoney(today.revenue)}
            </p>
            <p className="mt-2 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
               <Trend now={today.revenue} before={today.before.revenue} />
               against {today.since}, from {plural(today.orders, 'order')}
            </p>
            <div className="mt-5 flex flex-1 flex-col border-t pt-4">
               <MonthGrowth data={data} className="flex-1" />
            </div>
         </Tile>

         <Tile className="xl:col-span-3">
            <TileTitle>Best offer this month</TileTitle>
            <Winner offer={first} />
            <ul className="mt-3 flex flex-1 flex-col justify-evenly gap-2 border-t pt-3 text-sm">
               {rest.map((offer) => (
                  <li key={offer.title} className="flex items-center gap-2.5">
                     <OfferPicture look={offer.look} className="size-7 rounded-md" />
                     <span className="min-w-0 flex-1 truncate" title={offer.title}>
                        {offer.title}
                     </span>
                     <StockNote offer={offer} />
                     <span className="font-semibold tabular-nums">
                        {offer.units}
                     </span>
                  </li>
               ))}
            </ul>
         </Tile>

         <Tile className="xl:col-span-6">
            <TileTitle
               aside={
                  <span className="text-sm text-muted-foreground">
                     last 4 weeks
                  </span>
               }
            >
               When buyers order
            </TileTitle>
            <Heat rhythm={data.rhythm} from={6} className="mt-2 flex-1" />
         </Tile>
         <Tile className="xl:col-span-3">
            <MonthByShop data={data} />
         </Tile>
      </Board>
   );
}

function Winner({ offer }: { offer: Offer }) {
   return (
      <div className="mt-3">
         <OfferPicture look={offer.look} className="h-24 w-full" />
         <p className="mt-3 line-clamp-2 text-sm leading-snug font-medium">
            {offer.title}
         </p>
         <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
            <span className="text-2xl font-semibold tracking-tight text-foreground">
               {offer.units}
            </span>
            sold
            <Trend now={offer.units} before={offer.unitsBefore} />
            <StockNote offer={offer} />
         </p>
      </div>
   );
}
