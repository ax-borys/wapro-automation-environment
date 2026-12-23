'use client';

import { ArrowRightIcon, CheckCircleIcon } from '@phosphor-icons/react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import type { HomeData } from '../demo-home';
import { bestOffers, salesOf, tasksOf } from '../demo-home';
import {
   Board,
   Deliveries,
   DoneToday,
   OfferRow,
   SalesColumns,
   Tile,
   TileTitle,
   Trend,
} from '../parts';
import { SyncLine, age, kindMeta, plural, roughMoney } from '../shared';
import type { Signal, Tone } from '../signals';
import {
   clearSolid,
   signalsOf,
   toneMeta,
   totalOfSignals,
   withTone,
} from '../signals';

/** Colour means one thing: red is broken, amber is missing, blue is work. */
export function B04Colour({ data }: { data: HomeData }) {
   const signals = signalsOf(data);
   const today = salesOf(data, 'today');
   const month = salesOf(data, 'month');

   return (
      <Board className="xl:grid-rows-[auto_minmax(12rem,1fr)_minmax(12rem,1fr)]">
         <Block
            tone="todo"
            signals={withTone(signals, 'todo')}
            className="xl:col-span-5 xl:row-span-2"
            isBig
            whenClear={<DoneToday data={data} className="mt-5" />}
         >
            <Oldest data={data} />
         </Block>
         <Block
            tone="wrong"
            signals={withTone(signals, 'wrong')}
            className="xl:col-span-3"
         />
         <Block
            tone="missing"
            signals={withTone(signals, 'missing')}
            className="xl:col-span-4"
         />

         <Tile className="xl:col-span-7">
            <TileTitle aside={<SyncLine data={data} />}>Sales today</TileTitle>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
               <span className="text-4xl font-semibold tracking-tight">
                  {roughMoney(today.revenue)}
               </span>
               <Trend now={today.revenue} before={today.before.revenue} />
               <span className="text-sm text-muted-foreground">
                  {plural(today.orders, 'order')}
               </span>
            </div>
            <SalesColumns
               sales={today}
               period="today"
               className="mt-3 min-h-24 flex-1"
            />
         </Tile>

         <Tile className="xl:col-span-5">
            <TileTitle>Best offers this month</TileTitle>
            <ul className="mt-2 flex flex-1 flex-col justify-between gap-1.5">
               {bestOffers(data)
                  .slice(0, 4)
                  .map((offer) => (
                     <OfferRow key={offer.title} offer={offer} />
                  ))}
            </ul>
         </Tile>
         <Tile className="xl:col-span-4">
            <TileTitle
               aside={<Trend now={month.revenue} before={month.before.revenue} />}
            >
               December
            </TileTitle>
            <p className="mt-1 text-3xl font-semibold tracking-tight">
               {roughMoney(month.revenue)}
            </p>
            <SalesColumns
               sales={month}
               period="month"
               className="mt-3 min-h-20 flex-1"
            />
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

/** Who has waited longest, by name. */
function Oldest({ data }: { data: HomeData }) {
   return (
      <div className="mt-3">
         <h3 className="mb-1 text-sm text-blue-50">Waiting longest</h3>
         <ul className="grid gap-2 sm:grid-cols-3">
            {tasksOf(data, 'refund', 'receipt', 'invoice', 'send')
               .slice(0, 6)
               .map((task) => (
                  <li
                     key={task.id}
                     className="min-w-0 rounded-lg bg-white/15 px-3 py-2 text-sm"
                  >
                     <span className="block truncate font-medium">
                        {task.buyer}
                     </span>
                     <span className="block truncate text-blue-50">
                        {kindMeta[task.kind].name}, {age(task.placedAt)}
                     </span>
                  </li>
               ))}
         </ul>
      </div>
   );
}

function Block({
   tone,
   signals,
   isBig = false,
   className,
   whenClear,
   children,
}: {
   tone: Tone;
   signals: Array<Signal>;
   isBig?: boolean;
   className?: string;
   whenClear?: React.ReactNode;
   children?: React.ReactNode;
}) {
   const { name, clear, solid, quiet } = toneMeta[tone];

   if (!signals.length) {
      return (
         <Tile className={cn('border-transparent', clearSolid, className)}>
            <CheckCircleIcon aria-hidden weight="fill" className="size-7" />
            <p
               className={cn(
                  'mt-auto font-semibold tracking-tight',
                  isBig ? 'text-4xl' : 'text-2xl',
               )}
            >
               {clear}
            </p>
            {whenClear}
         </Tile>
      );
   }

   return (
      <Tile className={cn('border-transparent', solid, className)}>
         <h2 className="text-sm font-medium">{name}</h2>
         <p
            className={cn(
               'font-semibold tracking-tight',
               isBig ? 'text-7xl' : 'text-4xl',
            )}
         >
            {totalOfSignals(signals)}
         </p>
         {children}
         <ul className="mt-auto pt-3">
            {signals.map(({ id, icon: Sign, count, label, detail, href }) => (
               <li key={id} className="border-t border-current/20">
                  <Link
                     href={href}
                     className={cn(
                        'group flex items-center gap-3 rounded-sm text-sm outline-none hover:underline focus-visible:ring-3 focus-visible:ring-current/50',
                        isBig ? 'py-2' : 'py-1.5',
                     )}
                  >
                     <Sign aria-hidden className="size-4 shrink-0" />
                     <span className="min-w-0 flex-1 truncate font-medium">
                        {count} {label}
                     </span>
                     {isBig ? (
                        <span className={cn('whitespace-nowrap', quiet)}>
                           {detail}
                        </span>
                     ) : null}
                     <ArrowRightIcon
                        aria-hidden
                        className="size-4 transition-transform group-hover:translate-x-0.5"
                     />
                  </Link>
               </li>
            ))}
         </ul>
      </Tile>
   );
}
