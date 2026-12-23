'use client';

import { useId, useState } from 'react';
import {
   Tooltip,
   TooltipContent,
   TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

/** A tile picks the charts' colour with [--ink:…]. Without it they're black. */
const INK = 'var(--ink,var(--foreground))';

/** The same numbers as text, for screen readers. */
function Numbers({
   caption,
   rows,
}: {
   caption: string;
   rows: Array<{ key: string; text: string }>;
}) {
   return (
      // A table ignores the height of sr-only, so its wrapper gets it.
      <div className="sr-only">
      <table>
         <caption>{caption}</caption>
         <tbody>
            {rows.map(({ key, text }) => (
               <tr key={key}>
                  <th scope="row">{key}</th>
                  <td>{text}</td>
               </tr>
            ))}
         </tbody>
      </table>
      </div>
   );
}

export type Column = {
   key: string;
   value: number;
   /** What the tooltip says after the key. */
   text: string;
   /** Under the axis. Most columns have none. */
   label?: string;
   isStrong?: boolean;
};

/** Columns of one series. The strong ones are the point, the rest context. */
export function Columns({
   caption,
   columns,
   className,
}: {
   caption: string;
   columns: Array<Column>;
   className?: string;
}) {
   const max = Math.max(1, ...columns.map(({ value }) => value));

   return (
      <figure className={cn('relative m-0 flex h-32 flex-col', className)}>
         <div
            aria-hidden
            className="flex min-h-0 flex-1 items-stretch border-b border-current/15"
         >
            {columns.map(({ key, value, text, isStrong }) => (
               <Tooltip key={key}>
                  <TooltipTrigger asChild>
                     <div className="group flex min-w-0 flex-1 items-end justify-center px-px">
                        <div
                           className={cn(
                              'w-full max-w-6 rounded-t-sm transition-colors',
                              isStrong
                                 ? 'bg-[var(--ink,var(--foreground))]'
                                 : 'bg-[color-mix(in_oklab,var(--ink,var(--foreground))_28%,transparent)] group-hover:bg-[color-mix(in_oklab,var(--ink,var(--foreground))_50%,transparent)]',
                           )}
                           style={{ height: `${(value / max) * 100}%` }}
                        />
                     </div>
                  </TooltipTrigger>
                  <TooltipContent>
                     <span className="font-semibold">{text}</span>
                     {key}
                  </TooltipContent>
               </Tooltip>
            ))}
         </div>
         <div aria-hidden className="mt-1.5 flex h-4">
            {columns.map(({ key, label }) => (
               <span
                  key={key}
                  className="flex min-w-0 flex-1 justify-center text-xs whitespace-nowrap tabular-nums opacity-70"
               >
                  <span className="w-0 text-center">
                     <span className="inline-block -translate-x-1/2">
                        {label}
                     </span>
                  </span>
               </span>
            ))}
         </div>
         <Numbers caption={caption} rows={columns} />
      </figure>
   );
}

const WIDTH = 600;
const HEIGHT = 200;
/** Room above the highest point. */
const TOP = 10;

/**
 * This period over the previous one, both growing from zero. The pointer finds
 * the nearest day.
 */
export function Growth({
   caption,
   current,
   previous,
   names,
   labelOf,
   format,
   className,
}: {
   caption: string;
   current: Array<number>;
   previous: Array<number>;
   names: { current: string; previous: string };
   labelOf: (index: number) => string;
   format: (value: number) => string;
   className?: string;
}) {
   const [active, setActive] = useState<number | null>(null);
   const fill = useId();
   const count = Math.max(current.length, previous.length);
   const max = Math.max(...current, ...previous);
   const x = (index: number) => (index / (count - 1)) * WIDTH;
   const y = (value: number) => HEIGHT - (value / max) * (HEIGHT - TOP);
   const path = (values: Array<number>) =>
      values.map((value, i) => `${i ? 'L' : 'M'}${x(i)},${y(value)}`).join('');
   const last = current.length - 1;
   const shown = active ?? last;
   const dotIndex = Math.min(shown, last);

   return (
      <figure className={cn('relative m-0 flex min-h-40 flex-col', className)}>
         <figcaption className="mb-3 flex flex-wrap gap-x-3 gap-y-1 text-sm">
            <Key name={names.current} className="bg-[var(--ink,var(--foreground))]">
               {shown <= last ? format(current[shown]) : '–'}
            </Key>
            <Key name={names.previous} className="bg-current/30">
               {shown < previous.length ? format(previous[shown]) : '–'}
            </Key>
            <span className="ml-auto text-muted-foreground">
               {labelOf(shown)}
            </span>
         </figcaption>
         <div
            aria-hidden
            className="relative min-h-0 flex-1 border-b border-current/15"
            onPointerMove={(e) => {
               const box = e.currentTarget.getBoundingClientRect();
               const at = (e.clientX - box.left) / box.width;

               setActive(
                  Math.max(0, Math.min(count - 1, Math.round(at * (count - 1)))),
               );
            }}
            onPointerLeave={() => setActive(null)}
         >
            <svg
               viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
               preserveAspectRatio="none"
               className="absolute inset-0 size-full overflow-visible"
            >
               <defs>
                  <linearGradient id={fill} x1="0" x2="0" y1="0" y2="1">
                     <stop stopColor={INK} stopOpacity="0.2" />
                     <stop
                        offset="1"
                        stopColor={INK}
                        stopOpacity="0"
                     />
                  </linearGradient>
               </defs>
               <path
                  d={`${path(current)}L${x(last)},${HEIGHT}L0,${HEIGHT}Z`}
                  fill={`url(#${fill})`}
               />
               {[previous, current].map((values, i) => (
                  <path
                     key={i ? 'current' : 'previous'}
                     d={path(values)}
                     fill="none"
                     vectorEffect="non-scaling-stroke"
                     strokeWidth="2"
                     strokeLinejoin="round"
                     strokeLinecap="round"
                     stroke={i ? INK : 'currentColor'}
                     strokeOpacity={i ? 1 : 0.3}
                  />
               ))}
            </svg>
            {active === null ? null : (
               <span
                  className="absolute inset-y-0 w-px bg-current/30"
                  style={{ left: `${(shown / (count - 1)) * 100}%` }}
               />
            )}
            <span
               className="absolute size-2.5 -translate-1/2 rounded-full bg-[var(--ink,var(--foreground))] ring-2 ring-background"
               style={{
                  left: `${(dotIndex / (count - 1)) * 100}%`,
                  top: `${(y(current[dotIndex]) / HEIGHT) * 100}%`,
               }}
            />
         </div>
         <Numbers
            caption={caption}
            rows={current.map((value, i) => ({
               key: labelOf(i),
               text: `${format(value)}, ${names.previous}: ${format(previous[i] ?? 0)}`,
            }))}
         />
      </figure>
   );
}

function Key({
   name,
   className,
   children,
}: {
   name: string;
   className: string;
   children: React.ReactNode;
}) {
   return (
      <span className="inline-flex items-center gap-2">
         <span aria-hidden className={cn('h-0.5 w-3 rounded-full', className)} />
         <span className="font-medium tabular-nums">{children}</span>
         <span className="text-muted-foreground">{name}</span>
      </span>
   );
}

/** A part of a whole as one thin line. */
export function Meter({
   value,
   max,
   label,
   className,
}: {
   value: number;
   max: number;
   label: string;
   className?: string;
}) {
   return (
      <div
         role="meter"
         aria-label={label}
         aria-valuemin={0}
         aria-valuemax={max}
         aria-valuenow={value}
         className={cn(
            'h-1.5 w-full overflow-hidden rounded-full bg-current/10',
            className,
         )}
      >
         <div
            className="h-full rounded-full bg-[var(--ink,var(--foreground))]"
            style={{ width: `${Math.min(100, (value / max) * 100)}%` }}
         />
      </div>
   );
}

/** The shape of a row's last weeks. The row itself says the numbers. */
export function Spark({
   values,
   className,
}: {
   values: Array<number>;
   className?: string;
}) {
   const max = Math.max(1, ...values);
   const at = (value: number, i: number) =>
      `${(i / (values.length - 1)) * 100},${28 - (value / max) * 24}`;

   return (
      <svg
         aria-hidden
         viewBox="0 0 100 30"
         preserveAspectRatio="none"
         className={cn('h-7 w-20 shrink-0 overflow-visible', className)}
      >
         <polyline
            points={values.map(at).join(' ')}
            fill="none"
            stroke={INK}
            strokeWidth="1.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
         />
      </svg>
   );
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Orders by weekday and hour: the darker, the more. */
export function Heat({
   rhythm,
   from = 0,
   className,
}: {
   rhythm: Array<Array<number>>;
   /** The first hour shown. Nights are empty. */
   from?: number;
   className?: string;
}) {
   const max = Math.max(...rhythm.flat());
   const hours = rhythm[0].map((_, hour) => hour).slice(from);

   return (
      <figure
         className={cn('relative m-0 flex min-h-36 flex-col gap-1', className)}
      >
         <div aria-hidden className="flex flex-1 flex-col gap-0.5">
            {rhythm.map((row, day) => (
               <div key={WEEKDAYS[day]} className="flex min-h-4 flex-1 gap-0.5">
                  <span className="flex w-8 items-center text-xs opacity-70">
                     {WEEKDAYS[day]}
                  </span>
                  {hours.map((hour) => (
                     <Tooltip key={hour}>
                        <TooltipTrigger asChild>
                           <span
                              data-heat
                              className="flex-1 rounded-[3px] outline-offset-1 hover:outline-2"
                              style={{
                                 background: `color-mix(in oklab, ${INK} ${Math.round(6 + (row[hour] / max) * 94)}%, transparent)`,
                              }}
                           />
                        </TooltipTrigger>
                        <TooltipContent>
                           <span className="font-semibold">
                              {row[hour]} orders
                           </span>
                           {WEEKDAYS[day]}, {hour}:00–{hour + 1}:00
                        </TooltipContent>
                     </Tooltip>
                  ))}
               </div>
            ))}
         </div>
         <div aria-hidden className="flex gap-0.5 pl-8.5">
            {hours.map((hour) => (
               <span
                  key={hour}
                  className="w-0 flex-1 text-xs whitespace-nowrap tabular-nums opacity-70"
               >
                  {(hour - from) % 4 || hour > 22 ? null : `${hour}:00`}
               </span>
            ))}
         </div>
         <Numbers
            caption="Orders by weekday and hour, last four weeks"
            rows={rhythm.map((row, day) => ({
               key: WEEKDAYS[day],
               text: row.map((count, hour) => `${hour}:00 ${count}`).join(', '),
            }))}
         />
      </figure>
   );
}

export type Part = {
   name: string;
   value: number;
   /** What the legend and the tooltip say. */
   text: string;
   /** A background class. */
   color: string;
};

/** One whole, split. Its legend carries the numbers. */
export function Split({
   parts,
   className,
}: {
   parts: Array<Part>;
   className?: string;
}) {
   return (
      <div aria-hidden className={cn('flex h-2 gap-0.5', className)}>
         {parts.map(({ name, value, text, color }) =>
            value ? (
               <Tooltip key={name}>
                  <TooltipTrigger asChild>
                     <span
                        className={cn(
                           'min-w-1 rounded-sm first:rounded-l-full last:rounded-r-full',
                           color,
                        )}
                        style={{ flexGrow: value, flexBasis: 0 }}
                     />
                  </TooltipTrigger>
                  <TooltipContent>
                     <span className="font-semibold">{text}</span>
                     {name}
                  </TooltipContent>
               </Tooltip>
            ) : null,
         )}
      </div>
   );
}
