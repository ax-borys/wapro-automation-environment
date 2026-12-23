'use client';

import { CheckIcon } from '@phosphor-icons/react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { Heat } from '../charts';
import type { HomeData } from '../demo-home';
import { bestOffers, salesOf } from '../demo-home';
import {
   Board,
   MonthByShop,
   MonthGrowth,
   OfferRow,
   Tile,
   TileTitle,
   Trend,
} from '../parts';
import { SyncLine, plural, roughMoney } from '../shared';
import type { Signal } from '../signals';
import { signalsOf, toneMeta } from '../signals';

/** Every check the page makes, in a fixed place, whether it's fine or not. */
const CHECKS: Array<[id: string, name: string]> = [
   ['sync', 'Syncing'],
   ['failure', 'Orders saved'],
   ['unlinked', 'Products linked'],
   ['sold-out', 'In stock'],
   ['low', 'Enough stock'],
   ['refund', 'Refunds'],
   ['receipt', 'Receipts'],
   ['invoice', 'Invoices'],
   ['send', 'Parcels'],
];

/** Always dark, like a control room: lit cells are the ones to look at. */
export function B07Night({ data }: { data: HomeData }) {
   const signals = signalsOf(data);
   const today = salesOf(data, 'today');
   const lit = signals.length;

   return (
      <div className="dark min-h-full bg-background text-foreground [--ink:var(--color-emerald-400)] xl:h-full">
         <Board className="h-full xl:grid-rows-[minmax(20rem,1.35fr)_minmax(15rem,1fr)]">
            <Night className="xl:col-span-6">
               <TileTitle aside={<SyncLine data={data} />}>
                  {lit
                     ? `${lit} of ${CHECKS.length} checks need you`
                     : 'All checks passed'}
               </TileTitle>
               <ul className="mt-3 grid flex-1 grid-cols-3 gap-2">
                  {CHECKS.map(([id, name]) => (
                     <Check
                        key={id}
                        name={name}
                        signal={signals.find((signal) => signal.id === id)}
                     />
                  ))}
               </ul>
            </Night>

            <Night className="xl:col-span-6">
               <TileTitle
                  aside={
                     <Trend now={today.revenue} before={today.before.revenue} />
                  }
               >
                  Sales today
               </TileTitle>
               <div className="mt-1 flex flex-wrap items-baseline gap-x-4">
                  <span className="text-5xl font-semibold tracking-tight">
                     {roughMoney(today.revenue)}
                  </span>
                  <span className="text-sm text-muted-foreground">
                     {plural(today.orders, 'order')}, {data.onTheWay} parcels on
                     the way
                  </span>
               </div>
               <MonthGrowth data={data} className="mt-5 flex-1" />
            </Night>

            <Night className="xl:col-span-5">
               <TileTitle>Best offers this month</TileTitle>
               <ul className="mt-2 flex flex-1 flex-col justify-between gap-1.5">
                  {bestOffers(data)
                     .slice(0, 4)
                     .map((offer) => (
                        <OfferRow key={offer.title} offer={offer} />
                     ))}
               </ul>
            </Night>
            <Night className="xl:col-span-4">
               <TileTitle>When buyers order</TileTitle>
               <Heat rhythm={data.rhythm} from={7} className="mt-2 flex-1" />
            </Night>
            <Night className="xl:col-span-3">
               <MonthByShop data={data} />
            </Night>
         </Board>
      </div>
   );
}

const Night = ({ className, ...props }: React.ComponentProps<typeof Tile>) => (
   <Tile className={cn('bg-card', className)} {...props} />
);

const LIT = {
   wrong: 'bg-red-500 text-white hover:bg-red-400',
   missing: 'bg-amber-300 text-amber-950 hover:bg-amber-200',
   todo: 'bg-blue-500/25 text-blue-100 hover:bg-blue-500/35',
} as const;

function Check({ name, signal }: { name: string; signal?: Signal }) {
   if (!signal) {
      return (
         <li className="flex min-h-20 flex-col justify-between rounded-lg bg-white/5 p-3 text-sm text-muted-foreground">
            {name}
            <CheckIcon aria-label="Fine" className="size-5 text-emerald-400" />
         </li>
      );
   }

   const { tone, count, short, detail, href } = signal;

   return (
      <li className="flex min-h-20">
         <Link
            href={href}
            className={cn(
               'flex min-w-0 flex-1 flex-col justify-between rounded-lg p-3 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring',
               LIT[tone],
            )}
         >
            <span className="flex justify-between gap-2 font-medium">
               <span className="truncate">{short}</span>
               <span className="sr-only">{toneMeta[tone].name}</span>
            </span>
            <span className="flex items-baseline gap-2">
               <span className="text-3xl font-semibold tracking-tight">
                  {count}
               </span>
               <span className="truncate text-xs" title={detail}>
                  {detail}
               </span>
            </span>
         </Link>
      </li>
   );
}
