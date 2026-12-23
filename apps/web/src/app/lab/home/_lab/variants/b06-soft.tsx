'use client';

import { CheckIcon } from '@phosphor-icons/react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { Heat } from '../charts';
import type { HomeData, Offer } from '../demo-home';
import { bestOffers, salesOf } from '../demo-home';
import {
   Board,
   MonthGrowth,
   OfferPicture,
   Shops,
   StockNote,
   Tile,
   TileTitle,
   Trend,
   duration,
} from '../parts';
import { SyncLine, age, plural, roughMoney } from '../shared';
import {
   TONES,
   clearTint,
   signalsOf,
   toneMeta,
   totalOfSignals,
   withTone,
} from '../signals';

const Soft = ({ className, ...props }: React.ComponentProps<typeof Tile>) => (
   <Tile
      className={cn('rounded-2xl border-transparent bg-muted/70 p-5', className)}
      {...props}
   />
);

/** No lines at all: quiet surfaces, large numbers, and colour only in signs. */
export function B06Soft({ data }: { data: HomeData }) {
   const today = salesOf(data, 'today');
   const month = salesOf(data, 'month');
   const offers = bestOffers(data).slice(0, 5);

   return (
      <Board className="[--ink:var(--color-indigo-600)] xl:grid-rows-[minmax(17rem,1.15fr)_minmax(17rem,1fr)] dark:[--ink:var(--color-indigo-400)]">
         <Attention data={data} />

         <Soft className="xl:col-span-6">
            <TileTitle
               aside={<Trend now={month.revenue} before={month.before.revenue} />}
            >
               December
            </TileTitle>
            <p className="mt-1 text-4xl font-semibold tracking-tight">
               {roughMoney(month.revenue)}
            </p>
            <MonthGrowth data={data} className="mt-3 min-h-32 flex-1" />
         </Soft>

         <Soft className="xl:col-span-5">
            <TileTitle
               aside={
                  <span className="text-sm text-muted-foreground">
                     sold this month
                  </span>
               }
            >
               Best offers
            </TileTitle>
            <ol className="mt-3 flex min-h-48 flex-1 items-stretch gap-3">
               {offers.map((offer) => (
                  <Bar
                     key={offer.title}
                     offer={offer}
                     share={offer.units / offers[0].units}
                  />
               ))}
            </ol>
         </Soft>
         <Soft className="xl:col-span-4">
            <TileTitle>When buyers order</TileTitle>
            <Heat rhythm={data.rhythm} from={7} className="mt-3 flex-1" />
         </Soft>
         <div className="col-span-2 grid gap-3 xl:col-span-3">
            <Soft>
               <TileTitle
                  aside={
                     <Trend now={today.revenue} before={today.before.revenue} />
                  }
               >
                  Today
               </TileTitle>
               <p className="mt-1 mb-3 text-3xl font-semibold tracking-tight">
                  {roughMoney(today.revenue)}
               </p>
               <Shops data={data} period="today" />
            </Soft>
            <Soft className="justify-center">
               <p className="text-2xl font-semibold tracking-tight">
                  {duration(data.recordingTimes.at(-1) ?? 0)}
               </p>
               <p className="text-sm text-muted-foreground">
                  from order to document
               </p>
            </Soft>
         </div>
      </Board>
   );
}

function Attention({ data }: { data: HomeData }) {
   const signals = signalsOf(data);
   const total = totalOfSignals(signals);
   const oldest = data.tasks
      .toSorted((a, b) => +a.placedAt - +b.placedAt)
      .at(0);

   return (
      <Soft className="xl:col-span-6">
         <SyncLine data={data} />
         <h1 className="mt-1 text-4xl font-semibold tracking-tight text-balance">
            {total
               ? `${plural(total, 'thing')} need your attention`
               : 'Everything is done and nothing is wrong'}
         </h1>
         <p className="mt-2 text-base text-muted-foreground">
            {oldest
               ? `${oldest.buyer} has waited longest: ${age(oldest.placedAt)}.`
               : `${data.today.recorded} documents recorded and ${data.today.sent} orders sent today.`}
         </p>
         <dl className="mt-auto flex flex-col gap-3 pt-5">
            {TONES.map((tone) => {
               const own = withTone(signals, tone);

               return (
                  <div key={tone} className="flex items-baseline gap-3">
                     <dt className="w-16 shrink-0 text-sm text-muted-foreground">
                        {toneMeta[tone].name}
                     </dt>
                     <dd className="flex flex-wrap gap-1.5">
                        {own.map(({ id, icon: Sign, count, short, detail, href }) => (
                           <Link
                              key={id}
                              href={href}
                              title={detail}
                              className={cn(
                                 'inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium outline-none hover:brightness-95 focus-visible:ring-3 focus-visible:ring-ring/50',
                                 toneMeta[tone].tint,
                              )}
                           >
                              <Sign aria-hidden className="size-4" />
                              {short}
                              <span className="tabular-nums">{count}</span>
                           </Link>
                        ))}
                        {own.length ? null : (
                           <span
                              className={cn(
                                 'inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium',
                                 clearTint,
                              )}
                           >
                              <CheckIcon aria-hidden className="size-4" />
                              {toneMeta[tone].clear}
                           </span>
                        )}
                     </dd>
                  </div>
               );
            })}
         </dl>
      </Soft>
   );
}

/** An offer as a column: the picture stands on what it sold. */
function Bar({ offer, share }: { offer: Offer; share: number }) {
   return (
      <li className="flex min-w-0 flex-1 flex-col" title={offer.title}>
         <div className="flex flex-1 flex-col items-center justify-end">
            <span className="text-lg font-semibold tabular-nums">
               {offer.units}
            </span>
            <OfferPicture look={offer.look} className="my-1.5" />
            <span
               className="w-full max-w-16 rounded-t-md bg-[var(--ink)]"
               style={{ height: `${share * 50}%` }}
            />
         </div>
         <span className="mt-2 line-clamp-2 h-8 text-center text-xs leading-4">
            {offer.title}
         </span>
         <span className="mt-1 flex h-5 justify-center">
            <StockNote offer={offer} />
         </span>
      </li>
   );
}
