'use client';

// The third round: every design is one seamless sheet, put together from the
// parts that were liked in the second. A cell is a tile without its own frame.
import { ArrowRightIcon, CheckIcon } from '@phosphor-icons/react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { Columns, Heat } from './charts';
import type { HomeData, Offer, Period, Task, TaskKind } from './demo-home';
import {
   NOW,
   bestOffers,
   monthsOf,
   refundsOf,
   salesOf,
   tasksOf,
} from './demo-home';
import {
   AllClear,
   Board,
   Deliveries,
   DoneToday,
   MonthGrowth,
   OfferPicture,
   StockNote,
   Tile,
   TopBar,
   Trend,
   duration,
} from './parts';
import { KindIcon, age, kindMeta, plural, roughMoney } from './shared';
import type { Signal } from './signals';
import { clearTint, signalsOf, toneMeta } from './signals';

const OFFERS = '/integrations/allegro/offers';
const ORDERS = '/orders/repository';

export function Sheet({
   data,
   period,
   onPeriod,
   className,
   children,
}: {
   data: HomeData;
   period: Period;
   onPeriod: (period: Period) => void;
   className?: string;
   children: React.ReactNode;
}) {
   return (
      <Board
         head={<TopBar data={data} period={period} onPeriod={onPeriod} />}
         className={cn(
            'gap-px overflow-hidden rounded-xl border bg-border',
            className,
         )}
      >
         {children}
      </Board>
   );
}

/** With an address, its title leads to the page behind the numbers. */
export function Cell({
   title,
   href,
   aside,
   className,
   children,
}: {
   title?: React.ReactNode;
   href?: string;
   aside?: React.ReactNode;
   className?: string;
   children: React.ReactNode;
}) {
   return (
      <Tile className={cn('rounded-none border-0', className)}>
         {title ? (
            <div className="flex min-h-6 items-center justify-between gap-3">
               <h2 className="min-w-0 text-sm font-medium">
                  {href ? (
                     <Link
                        href={href}
                        className="group flex items-center gap-1.5 rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                     >
                        <span className="truncate">{title}</span>
                        <ArrowRightIcon
                           aria-hidden
                           className="size-3.5 shrink-0 opacity-40 transition-transform group-hover:translate-x-0.5 group-hover:opacity-100"
                        />
                     </Link>
                  ) : (
                     <span className="block truncate">{title}</span>
                  )}
               </h2>
               {typeof aside === 'string' ? (
                  <span className="shrink-0 text-sm text-muted-foreground">
                     {aside}
                  </span>
               ) : (
                  aside
               )}
            </div>
         ) : null}
         {children}
      </Tile>
   );
}

/* ---------- Numbers of the period ---------- */

export type Fact = {
   name: string;
   value: string;
   detail?: string;
   trend?: { now: number; before: number; lessIsBetter?: boolean };
   href: string;
};

const each = ({ revenue, orders }: { revenue: number; orders: number }) =>
   revenue / Math.max(1, orders);

/** Six numbers. The first four follow the period. */
export function factsOf(data: HomeData, period: Period): Array<Fact> {
   const sales = salesOf(data, period);
   const refunds = refundsOf(period);
   const time = data.recordingTimes.at(-1) ?? 0;

   return [
      {
         name: 'Sales',
         value: roughMoney(sales.revenue),
         trend: { now: sales.revenue, before: sales.before.revenue },
         href: ORDERS,
      },
      {
         name: 'Orders',
         value: String(sales.orders),
         trend: { now: sales.orders, before: sales.before.orders },
         href: ORDERS,
      },
      {
         name: 'Average order',
         value: roughMoney(each(sales)),
         trend: { now: each(sales), before: each(sales.before) },
         href: ORDERS,
      },
      {
         name: 'Refunded',
         value: roughMoney(refunds.amount),
         detail: plural(refunds.orders, 'order'),
         href: ORDERS,
      },
      {
         name: 'Recorded in',
         value: duration(time),
         trend: {
            now: time,
            before: data.recordingTimes[6],
            lessIsBetter: true,
         },
         href: '/orders/pending',
      },
      {
         name: 'On the way',
         value: String(data.onTheWay),
         detail: `${data.deliveredToday} arrived`,
         href: ORDERS,
      },
   ];
}

const FactExtra = ({ fact: { trend, detail } }: { fact: Fact }) =>
   trend ? (
      <Trend {...trend} />
   ) : (
      <span className="text-xs whitespace-nowrap text-muted-foreground">
         {detail}
      </span>
   );

/** Each number in its own cell: they make a row of the sheet. */
export const FactCells = ({
   facts,
   pointing,
   className = 'xl:col-span-2',
}: {
   facts: Array<Fact>;
   pointing?: Pointing;
   className?: string;
}) =>
   facts.map((fact) => (
      <Tile
         key={fact.name}
         className={cn('col-span-1 rounded-none border-0 p-0', className)}
      >
         <Link
            href={fact.href}
            {...pointerOn(fact.name, pointing)}
            className={cn(
               'flex flex-1 flex-col justify-center px-4 py-3 outline-none hover:bg-muted/60 focus-visible:bg-muted',
               pointing?.id === fact.name && 'bg-muted',
            )}
         >
            <h2 className="truncate text-xs text-muted-foreground">
               {fact.name}
            </h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-2">
               <span className="text-xl font-semibold tracking-tight whitespace-nowrap">
                  {fact.value}
               </span>
               <FactExtra fact={fact} />
            </p>
         </Link>
      </Tile>
   ));

/** The same numbers as lines, for a narrow place. */
export function FactLines({
   facts,
   className,
}: {
   facts: Array<Fact>;
   className?: string;
}) {
   return (
      <ul className={cn('flex flex-1 flex-col divide-y text-sm', className)}>
         {facts.map((fact) => (
            <li key={fact.name} className="flex max-h-14 flex-1">
               <Link
                  href={fact.href}
                  className="flex min-w-0 flex-1 items-center gap-2 py-1.5 outline-none hover:underline focus-visible:underline"
               >
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">
                     {fact.name}
                  </span>
                  <FactExtra fact={fact} />
                  <span className="font-semibold whitespace-nowrap tabular-nums">
                     {fact.value}
                  </span>
               </Link>
            </li>
         ))}
      </ul>
   );
}

/* ---------- Pointing at one thing to see it elsewhere ---------- */

export type Pointing = {
   id: string | null;
   point: (id: string) => void;
   leave: () => void;
};

export const pointerOn = (id: string, pointing?: Pointing) =>
   pointing
      ? {
           onPointerEnter: () => pointing.point(id),
           onPointerLeave: pointing.leave,
           onFocus: () => pointing.point(id),
        }
      : {};

/* ---------- Nine checks ---------- */

export type Check = { id: string; name: string; signal?: Signal };

/** Always the same nine in the same places, whether they're fine or not. */
export function checksOf(data: HomeData): Array<Check> {
   const signals = signalsOf(data);

   return [
      { id: 'sync', name: 'Syncing' },
      { id: 'failure', name: 'Orders saved' },
      { id: 'unlinked', name: 'Products linked' },
      { id: 'sold-out', name: 'In stock' },
      { id: 'low', name: 'Enough stock' },
      { id: 'refund', name: 'Refunds' },
      { id: 'receipt', name: 'Receipts' },
      { id: 'invoice', name: 'Invoices' },
      { id: 'send', name: 'Parcels' },
   ].map((check) => ({
      ...check,
      signal: signals.find(({ id }) => id === check.id),
   }));
}

/** Calm = only what's wrong has a colour. */
type Look = 'quiet' | 'calm' | 'tint' | 'solid';

/** A lit check leads to its page; a fine one says so. */
export function CheckCell({
   check: { id, name, signal },
   look,
   pointing,
   onPoint,
}: {
   check: Check;
   look: Look;
   pointing?: Pointing;
   /** The pointer or the keyboard is on a lit check. */
   onPoint?: (id: string) => void;
}) {
   if (!signal) {
      return (
         <li className="flex min-w-0 bg-background">
            <span className="flex min-w-0 flex-1 flex-col justify-between gap-1 p-3 text-sm text-muted-foreground">
               <span className="truncate">{name}</span>
               <CheckIcon
                  aria-label="Fine"
                  className="size-5 text-green-600 dark:text-green-400"
               />
            </span>
         </li>
      );
   }

   const { tone, count, short, detail, href, icon: Sign } = signal;
   const isQuiet = look === 'quiet' || (look === 'calm' && tone !== 'wrong');
   const isSolid = look === 'solid';

   return (
      <li className="flex min-w-0 bg-background">
         <Link
            href={href}
            onPointerEnter={() => onPoint?.(id)}
            onFocus={() => onPoint?.(id)}
            {...pointerOn(id, pointing)}
            className={cn(
               'flex min-w-0 flex-1 flex-col justify-between gap-1 p-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset',
               isQuiet
                  ? 'bg-background hover:bg-muted/60'
                  : cn(
                       toneMeta[tone][isSolid ? 'solid' : 'tint'],
                       'hover:brightness-95',
                    ),
               pointing?.id === id && 'ring-2 ring-current ring-inset',
            )}
         >
            <span className="flex items-center justify-between gap-2">
               <span className="truncate font-medium">{short}</span>
               <span className="sr-only">{toneMeta[tone].name}</span>
               <Sign
                  aria-hidden
                  weight={isQuiet ? 'bold' : 'regular'}
                  className={cn('size-4 shrink-0', isQuiet && inkOf[tone])}
               />
            </span>
            <span className="block min-w-0">
               <span className="block text-3xl leading-none font-semibold tracking-tight">
                  {count}
               </span>
               <span
                  className={cn(
                     'mt-1 block truncate text-xs',
                     isSolid && toneMeta[tone].quiet,
                     isQuiet && 'text-muted-foreground',
                  )}
                  title={detail}
               >
                  {detail}
               </span>
            </span>
         </Link>
      </li>
   );
}

/** Edge to edge, for a cell without padding. */
export function Checks({
   data,
   className,
   ...props
}: {
   data: HomeData;
   className?: string;
} & Omit<React.ComponentProps<typeof CheckCell>, 'check'>) {
   return (
      <ul className={cn('grid flex-1 grid-cols-3 gap-px bg-border', className)}>
         {checksOf(data).map((check) => (
            <CheckCell key={check.id} check={check} {...props} />
         ))}
      </ul>
   );
}

const inkOf = {
   wrong: 'text-red-600 dark:text-red-400',
   missing: 'text-amber-500 dark:text-amber-400',
   todo: 'text-blue-600 dark:text-blue-400',
} as const;

/* ---------- Names ---------- */

const DAY = 24 * 60 * 60 * 1000;

export function NameRow({ task }: { task: Task }) {
   const isOld = NOW.getTime() - task.placedAt.getTime() > DAY;

   return (
      <Link
         href={kindMeta[task.kind].href}
         title={`${kindMeta[task.kind].action}: ${task.note ?? task.items}`}
         className="flex min-w-0 flex-1 items-center gap-2.5 py-1 text-sm outline-none hover:bg-muted/60 focus-visible:bg-muted"
      >
         <KindIcon kind={task.kind} />
         <span className="min-w-0 flex-1 truncate">
            <span className="font-medium">{task.buyer}</span>{' '}
            <span className="text-muted-foreground">
               {task.note ?? task.items}
            </span>
         </span>
         <span
            className={cn(
               'whitespace-nowrap text-muted-foreground tabular-nums',
               isOld && 'font-medium text-red-700 dark:text-red-400',
            )}
         >
            {age(task.placedAt)}
         </span>
      </Link>
   );
}

/** The orders that have waited longest, by buyer. */
export function Names({
   data,
   limit,
   kinds = ['failure', 'refund', 'unlinked', 'receipt', 'invoice', 'send'],
}: {
   data: HomeData;
   limit: number;
   kinds?: Array<TaskKind>;
}) {
   const tasks = tasksOf(data, ...kinds);

   return tasks.length ? (
      <ul className="mt-1 flex flex-1 flex-col divide-y">
         {tasks.slice(0, limit).map((task) => (
            <li key={task.id} className="flex max-h-12 flex-1">
               <NameRow task={task} />
            </li>
         ))}
      </ul>
   ) : (
      <div className="mt-2 flex flex-1 flex-col justify-between gap-3">
         <AllClear tone="todo" />
         <DoneToday
            data={data}
            className="gap-1 [&_dd]:text-2xl [&>div]:flex-row-reverse [&>div]:items-baseline [&>div]:justify-end [&>div]:gap-2"
         />
      </div>
   );
}

/** The usual cell around the names, with the way to all of them. */
export const NamesCell = ({
   data,
   limit,
   className,
}: {
   data: HomeData;
   limit: number;
   className?: string;
}) => (
   <Cell
      title="Waiting longest"
      href="/orders/pending"
      aside={plural(data.tasks.length, 'order')}
      className={className}
   >
      <Names data={data} limit={limit} />
   </Cell>
);

/* ---------- The way of an order ---------- */

export type Stage = {
   name: string;
   value: number;
   detail: string;
   stops: Array<Signal>;
   tasks: Array<Task>;
   clear: string;
};

export function stagesOf(data: HomeData): Array<Stage> {
   const signals = signalsOf(data);
   const pick = (...ids: Array<string>) =>
      signals.filter(({ id }) => ids.includes(id));
   const toRecord = tasksOf(data, 'receipt', 'invoice', 'unlinked');
   const toSend = tasksOf(data, 'send');

   return [
      {
         name: 'Came in today',
         value: data.today.orders,
         detail: roughMoney(data.today.revenue),
         stops: pick('sync', 'failure'),
         tasks: tasksOf(data, 'failure'),
         clear: 'All of them saved',
      },
      {
         name: 'Waiting for a document',
         value: toRecord.length,
         detail: `${data.today.recorded} done today`,
         stops: pick('unlinked', 'receipt', 'invoice'),
         tasks: toRecord,
         clear: 'Nothing to record',
      },
      {
         name: 'Waiting for a parcel',
         value: toSend.length,
         detail: `${data.today.sent} sent today`,
         stops: pick('send'),
         tasks: toSend,
         clear: 'Nothing to send',
      },
      {
         name: 'On the way',
         value: data.onTheWay,
         detail: `${data.deliveredToday} arrived today`,
         stops: pick('refund'),
         tasks: tasksOf(data, 'refund'),
         clear: 'No refunds to confirm',
      },
   ];
}

/** Problems as small buttons, each leading to its page. */
export function Chips({
   signals,
   clear,
}: {
   signals: Array<Signal>;
   /** Said when there are none. */
   clear: string;
}) {
   return (
      <ul className="flex flex-wrap gap-1.5">
         {signals.map(({ id, icon: Sign, tone, count, short, detail, href }) => (
            <li key={id}>
               <Link
                  href={href}
                  title={detail}
                  className={cn(
                     'inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm font-medium outline-none hover:brightness-95 focus-visible:ring-3 focus-visible:ring-ring/50',
                     toneMeta[tone].tint,
                  )}
               >
                  <Sign aria-hidden className="size-4" />
                  {short}
                  <span className="tabular-nums">{count}</span>
               </Link>
            </li>
         ))}
         {signals.length ? null : (
            <li
               className={cn('rounded-md px-2 py-1 text-sm font-medium', clearTint)}
            >
               {clear}
            </li>
         )}
      </ul>
   );
}

/** Four cells in a row, with an arrow where one leads to the next. */
export const WayCells = ({ data }: { data: HomeData }) =>
   stagesOf(data).map((stage, i) => (
      <Tile
         key={stage.name}
         className="relative gap-3 rounded-none border-0 xl:col-span-3"
      >
         <div>
            <h2 className="text-sm text-muted-foreground">{stage.name}</h2>
            <p className="flex items-baseline gap-2">
               <span className="text-3xl font-semibold tracking-tight">
                  {stage.value}
               </span>
               <span className="text-sm text-muted-foreground">
                  {stage.detail}
               </span>
            </p>
         </div>
         <Chips signals={stage.stops} clear={stage.clear} />
         {i < 3 ? (
            <span
               aria-hidden
               className="absolute top-6 -right-3 z-10 hidden size-6 items-center justify-center rounded-full border bg-background xl:flex"
            >
               <ArrowRightIcon className="size-3" />
            </span>
         ) : null}
      </Tile>
   ));

/* ---------- Offers ---------- */

/** This month against the previous one, whatever the period is. */
export const OfferTrend = ({
   offer: { daily, unitsBefore },
}: {
   offer: Offer;
}) => (
   <span
      title="This month against the previous one"
      className="inline-flex items-center"
   >
      <Trend now={daily.reduce((a, b) => a + b, 0)} before={unitsBefore} />
   </span>
);

/** The best offer, with everything there is to know about it. */
export function Winner({
   offer,
   className,
   pictureClassName,
   hasDays = true,
}: {
   offer: Offer;
   className?: string;
   pictureClassName?: string;
   hasDays?: boolean;
}) {
   return (
      <Link
         href={OFFERS}
         className={cn(
            'group mt-3 flex flex-1 flex-col gap-3 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
            className,
         )}
      >
         <OfferPicture
            look={offer.look}
            className={cn(
               'min-h-16 w-full flex-1 [&>svg]:size-12',
               pictureClassName,
            )}
         />
         <span className="block min-w-0">
            <span className="block truncate text-sm font-medium group-hover:underline">
               {offer.title}
            </span>
            <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
               <span className="text-3xl leading-none font-semibold tracking-tight">
                  {offer.units}
               </span>
               <span className="text-sm whitespace-nowrap text-muted-foreground">
                  sold, {roughMoney(offer.revenue)}
               </span>
               <OfferTrend offer={offer} />
               <StockNote offer={offer} />
            </span>
         </span>
         {hasDays ? (
            <Columns
               caption={`${offer.title}, sold by day`}
               className="h-14 [&>div:nth-child(2)]:hidden"
               columns={offer.daily.map((units, day) => ({
                  key: `${day + 1} December`,
                  value: units,
                  text: `${units} sold`,
                  isStrong: day === offer.daily.length - 1,
               }))}
            />
         ) : null}
      </Link>
   );
}

/** The places after the winner. */
export function Runners({
   offers,
   from = 2,
   className,
}: {
   offers: Array<Offer>;
   /** The place of the first one. */
   from?: number;
   className?: string;
}) {
   return (
      <ol className={cn('flex flex-1 flex-col divide-y text-sm', className)}>
         {offers.map((offer, i) => (
            <li key={offer.title} className="flex max-h-16 flex-1">
               <Link
                  href={OFFERS}
                  className="flex min-w-0 flex-1 items-center gap-2.5 py-1 outline-none hover:bg-muted/60 focus-visible:bg-muted"
               >
                  <span className="w-3 text-xs text-muted-foreground tabular-nums">
                     {from + i}
                  </span>
                  <OfferPicture look={offer.look} className="size-7 rounded-md" />
                  <span className="min-w-0 flex-1 truncate" title={offer.title}>
                     {offer.title}
                  </span>
                  <StockNote offer={offer} />
                  <span className="font-semibold tabular-nums">
                     {offer.units}
                  </span>
               </Link>
            </li>
         ))}
      </ol>
   );
}

/** The winner over the places after it. */
export function OffersCell({
   data,
   period,
   runners = 3,
   hasDays = false,
   className,
}: {
   data: HomeData;
   period: Period;
   runners?: number;
   hasDays?: boolean;
   className?: string;
}) {
   const [first, ...rest] = bestOffers(data, period);

   return (
      <Cell title="Best offer" href={OFFERS} className={className}>
         <Winner offer={first} hasDays={hasDays} />
         {runners ? (
            <Runners
               offers={rest.filter(({ units }) => units).slice(0, runners)}
               className="mt-3 flex-none border-t *:h-9"
            />
         ) : null}
      </Cell>
   );
}

/* ---------- Charts in their cells ---------- */

export function MonthsCell({
   data,
   title = 'December against November',
   className,
}: {
   data: HomeData;
   title?: string;
   className?: string;
}) {
   const { now, before } = monthsOf(data);

   return (
      <Cell
         title={title}
         href={ORDERS}
         aside={<Trend now={now.revenue} before={before.revenue} />}
         className={className}
      >
         <MonthGrowth data={data} className="mt-2 min-h-32 flex-1" />
      </Cell>
   );
}

export const HeatCell = ({
   data,
   className,
}: {
   data: HomeData;
   className?: string;
}) => (
   <Cell title="When buyers order" aside="last 4 weeks" className={className}>
      <Heat rhythm={data.rhythm} from={7} className="mt-2 flex-1" />
   </Cell>
);

export const LeaveCell = ({
   data,
   className,
}: {
   data: HomeData;
   className?: string;
}) => (
   <Cell
      title="How orders leave"
      href="/integrations/allegro/delivery-methods"
      className={className}
   >
      <div className="mt-2 flex flex-1 flex-col">
         <Deliveries data={data} />
      </div>
   </Cell>
);
