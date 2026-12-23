'use client';

import {
   ArrowDownRightIcon,
   ArrowRightIcon,
   ArrowUpRightIcon,
   CheckIcon,
} from '@phosphor-icons/react';
import { Bug, Package, Rat, SprayCan, SquareDashedBottom } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { Columns, Growth, Meter, Spark, Split } from './charts';
import type { HomeData, Offer, Period, Sales } from './demo-home';
import { NOW, PERIODS, addUp, isPeriod, monthsOf, salesOf } from './demo-home';
import { SyncLine, plural, roughMoney } from './shared';
import type { Signal, Tone } from './signals';
import { clearTint, toneMeta } from './signals';

/* ---------- The board and its tiles ---------- */

/** Fills the screen; rows grow with it. On a narrow one it scrolls. */
export function Board({
   children,
   head,
   className,
}: {
   children: React.ReactNode;
   head?: React.ReactNode;
   className?: string;
}) {
   return (
      <div className="flex min-h-full flex-col gap-3 p-4">
         {head}
         <div
            className={cn(
               'grid flex-1 grid-cols-2 gap-3 xl:grid-cols-12',
               className,
            )}
         >
            {children}
         </div>
      </div>
   );
}

export const Tile = ({
   className,
   ...props
}: React.ComponentProps<'section'>) => (
   <section
      className={cn(
         'col-span-2 flex min-w-0 flex-col rounded-xl border bg-background p-4',
         className,
      )}
      {...props}
   />
);

export function TileTitle({
   children,
   aside,
   className,
}: {
   children: React.ReactNode;
   aside?: React.ReactNode;
   className?: string;
}) {
   return (
      <div className="flex min-h-6 items-center justify-between gap-3">
         <h2 className={cn('truncate text-sm font-medium', className)}>
            {children}
         </h2>
         {aside}
      </div>
   );
}

/** A small tile with one number. */
export function NumberTile({
   title,
   value,
   children,
   className,
}: {
   title: string;
   value: React.ReactNode;
   /** What makes the number mean something. */
   children: React.ReactNode;
   className?: string;
}) {
   return (
      <Tile className={cn('col-span-1', className)}>
         <TileTitle>{title}</TileTitle>
         <p className="mt-1 text-3xl font-semibold tracking-tight">{value}</p>
         <div className="mt-auto pt-2 text-sm text-muted-foreground">
            {children}
         </div>
      </Tile>
   );
}

/** The day, whether syncing works, and the period every number is for. */
export function TopBar({
   data,
   period,
   onPeriod,
}: {
   data: HomeData;
   period?: Period;
   onPeriod?: (period: Period) => void;
}) {
   return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
         <h1 className="text-lg font-semibold tracking-tight">
            Wednesday, 23 December
         </h1>
         <SyncLine data={data} />
         {period ? (
            <Tabs
               value={period}
               onValueChange={(value) => {
                  if (isPeriod(value)) {
                     onPeriod?.(value);
                  }
               }}
               className="ml-auto"
            >
               <TabsList aria-label="Period" className="h-8!">
                  {Object.entries(PERIODS).map(([id, name]) => (
                     <TabsTrigger key={id} value={id}>
                        {name}
                     </TabsTrigger>
                  ))}
               </TabsList>
            </Tabs>
         ) : null}
      </div>
   );
}

/* ---------- Numbers ---------- */

/** How much it changed. More is better, unless the caller says otherwise. */
export function Trend({
   now,
   before,
   lessIsBetter = false,
   className,
}: {
   now: number;
   before: number;
   lessIsBetter?: boolean;
   className?: string;
}) {
   const percent = Math.round(((now - before) / Math.max(1, before)) * 100);
   const isUp = percent >= 0;
   const Arrow = isUp ? ArrowUpRightIcon : ArrowDownRightIcon;

   return (
      <span
         className={cn(
            'inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-xs font-medium tabular-nums',
            isUp === lessIsBetter
               ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300'
               : 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300',
            className,
         )}
      >
         <Arrow aria-hidden className="size-3" />
         <span className="sr-only">{isUp ? 'up' : 'down'}</span>
         {Math.abs(percent)}%
      </span>
   );
}

/** "3 h 10 min" */
export const duration = (minutes: number) =>
   minutes < 60
      ? `${minutes} min`
      : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;

/** Sales over the period. The current hour or day is the dark one. */
export function SalesColumns({
   sales,
   period,
   className,
}: {
   sales: Sales;
   period: Period;
   className?: string;
}) {
   const current =
      period === 'today' ? NOW.getHours() : sales.columns.length - 1;

   return (
      <Columns
         caption={`Sales, ${PERIODS[period]}`}
         className={className}
         columns={sales.columns.map(({ key, label, revenue, orders }, i) => ({
            key,
            label,
            value: revenue,
            text: `${roughMoney(revenue)}, ${plural(orders, 'order')}`,
            isStrong: i === current,
         }))}
      />
   );
}

/** This month growing next to the previous one. */
export function MonthGrowth({
   data,
   className,
}: {
   data: HomeData;
   className?: string;
}) {
   const { current, previous } = monthsOf(data);

   return (
      <Growth
         className={className}
         caption="Sales added up day by day"
         current={addUp(current.map(({ revenue }) => revenue))}
         previous={addUp(previous.map(({ revenue }) => revenue))}
         names={{ current: 'December', previous: 'November' }}
         labelOf={(i) => (i ? `Days 1–${i + 1}` : 'Day 1')}
         format={roughMoney}
      />
   );
}

/* ---------- Signals ---------- */

export function ToneIcon({
   signal: { icon: Sign, tone },
   className,
}: {
   signal: Signal;
   className?: string;
}) {
   return (
      <span
         aria-hidden
         className={cn(
            'flex size-8 shrink-0 items-center justify-center rounded-lg',
            toneMeta[tone].tint,
            className,
         )}
      >
         <Sign className="size-4" />
      </span>
   );
}

/** One problem or job, leading to the page where it's solved. */
export function SignalRow({
   signal,
   isCompact = false,
}: {
   signal: Signal;
   isCompact?: boolean;
}) {
   const { count, label, short, detail, href } = signal;

   return (
      <Link
         href={href}
         className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm outline-none hover:bg-current/5 focus-visible:ring-3 focus-visible:ring-ring/50"
      >
         <ToneIcon signal={signal} className={cn(isCompact && 'size-7')} />
         <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate font-medium">
               {isCompact ? short : `${count} ${label}`}
            </span>
            <span className="block truncate text-xs opacity-70">{detail}</span>
         </span>
         {isCompact ? (
            <span className="text-base font-semibold tabular-nums">{count}</span>
         ) : (
            <ArrowRightIcon
               aria-hidden
               className="size-4 opacity-40 transition-transform group-hover:translate-x-0.5 group-hover:opacity-100"
            />
         )}
      </Link>
   );
}

/** Said out loud, so an empty tile isn't mistaken for a broken one. */
export function AllClear({
   tone,
   className,
}: {
   tone: Tone;
   className?: string;
}) {
   return (
      <p className={cn('flex items-center gap-3 text-sm', className)}>
         <span
            aria-hidden
            className={cn(
               'flex size-8 items-center justify-center rounded-lg',
               clearTint,
            )}
         >
            <CheckIcon className="size-4" />
         </span>
         {toneMeta[tone].clear}
      </p>
   );
}

/* ---------- Offers ---------- */

const looks: Record<Offer['look'], { icon: LucideIcon; tint: string }> = {
   poison: {
      icon: Rat,
      tint: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
   },
   box: {
      icon: Package,
      tint: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
   },
   gel: {
      icon: Bug,
      tint: 'bg-lime-100 text-lime-800 dark:bg-lime-950 dark:text-lime-300',
   },
   spray: {
      icon: SprayCan,
      tint: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
   },
   trap: {
      icon: SquareDashedBottom,
      tint: 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300',
   },
};

/** Stands in for the offer's Allegro picture, which the demo doesn't have. */
export function OfferPicture({
   look,
   className,
}: {
   look: Offer['look'];
   className?: string;
}) {
   const { icon: Sign, tint } = looks[look];

   return (
      <span
         aria-hidden
         className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-lg',
            tint,
            className,
         )}
      >
         <Sign className="size-1/2" strokeWidth={1.5} />
      </span>
   );
}

/** Says nothing while there's enough. */
export function StockNote({
   offer: { stock, daysLeft },
   className,
}: {
   offer: Offer;
   className?: string;
}) {
   if (daysLeft === null || daysLeft >= 5) {
      return null;
   }

   return (
      <span
         className={cn(
            'rounded-md px-1.5 py-0.5 text-xs font-medium whitespace-nowrap',
            stock ? toneMeta.missing.tint : toneMeta.wrong.tint,
            className,
         )}
      >
         {stock
            ? `${plural(Math.max(1, daysLeft), 'day')} left`
            : 'Out of stock'}
      </span>
   );
}

/** The usual row: picture, name, how it's selling, and how much. */
export function OfferRow({
   offer,
   by = 'units',
   hasSpark = true,
   isTall = false,
}: {
   offer: Offer;
   by?: 'units' | 'revenue';
   hasSpark?: boolean;
   /** Room for two lines of the name. */
   isTall?: boolean;
}) {
   return (
      <li className="flex items-center gap-3 text-sm">
         <OfferPicture look={offer.look} />
         <span className="min-w-0 flex-1 leading-tight">
            <span
               className={cn(
                  'font-medium',
                  isTall ? 'line-clamp-2' : 'block truncate',
               )}
               title={offer.title}
            >
               {offer.title}
            </span>
            <span className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
               {by === 'units'
                  ? roughMoney(offer.revenue)
                  : `${offer.units} sold`}
               <StockNote offer={offer} />
            </span>
         </span>
         {hasSpark ? (
            <Spark
               values={offer.daily.slice(-14)}
               className={cn(isTall && 'w-14')}
            />
         ) : null}
         <span className="min-w-10 text-right text-base font-semibold tabular-nums">
            {by === 'units' ? offer.units : roughMoney(offer.revenue)}
         </span>
      </li>
   );
}

/* ---------- Other analytics ---------- */

/** Which shop earns how much. Its colours belong to the shops everywhere. */
export function Shops({
   data,
   period,
}: {
   data: HomeData;
   period: 'today' | 'month';
}) {
   const colors = [
      'bg-[#257de0] dark:bg-[#338ced]',
      'bg-[#f47230] dark:bg-[#e76624]',
   ];
   const parts = data.shops.map((shop, i) => ({
      name: shop.name,
      value: shop[period],
      text: roughMoney(shop[period]),
      color: colors[i],
   }));

   return (
      <div className="flex flex-col gap-2.5">
         <Split parts={parts} />
         <ul className="flex flex-col gap-1 text-sm">
            {parts.map(({ name, text, color }) => (
               <li key={name} className="flex items-center gap-2">
                  <span aria-hidden className={cn('size-2 rounded-xs', color)} />
                  <span className="min-w-0 flex-1 truncate">{name}</span>
                  <span className="font-medium tabular-nums">{text}</span>
               </li>
            ))}
         </ul>
      </div>
   );
}

/** The month day by day, and which shop it came from. */
export function MonthByShop({ data }: { data: HomeData }) {
   const month = salesOf(data, 'month');

   return (
      <>
         <TileTitle
            aside={<Trend now={month.revenue} before={month.before.revenue} />}
         >
            December by shop
         </TileTitle>
         <p className="mt-1 text-3xl font-semibold tracking-tight">
            {roughMoney(month.revenue)}
         </p>
         <SalesColumns
            sales={month}
            period="month"
            className="my-2 min-h-14 flex-1"
         />
         <Shops data={data} period="month" />
      </>
   );
}

/** What the day already brought, for the place where work would be. */
export function DoneToday({
   data,
   className,
}: {
   data: HomeData;
   className?: string;
}) {
   return (
      <dl className={cn('flex flex-col gap-3', className)}>
         {[
            [data.today.recorded, 'documents recorded today'],
            [data.today.sent, 'orders sent today'],
            [data.deliveredToday, 'parcels arrived today'],
         ].map(([count, name]) => (
            <div key={name} className="flex flex-col-reverse">
               <dt className="text-sm opacity-80">{name}</dt>
               <dd className="text-3xl font-semibold tracking-tight">{count}</dd>
            </div>
         ))}
      </dl>
   );
}

/** How orders leave, the most used first. */
export function Deliveries({ data }: { data: HomeData }) {
   const all = data.deliveries.reduce((sum, { orders }) => sum + orders, 0);

   return (
      <ul className="flex flex-1 flex-col justify-around gap-2 text-sm">
         {data.deliveries.map(({ name, orders }) => (
            <li key={name}>
               <span className="flex justify-between gap-3">
                  <span className="truncate">{name}</span>
                  <span className="tabular-nums">
                     {Math.round((orders / all) * 100)}%
                  </span>
               </span>
               <Meter
                  className="mt-1"
                  value={orders}
                  max={data.deliveries[0].orders}
                  label={name}
               />
            </li>
         ))}
      </ul>
   );
}
