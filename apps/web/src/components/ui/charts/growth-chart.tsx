'use client';

import { useId, useState } from 'react';
import { cn } from '@/lib/utils';
import { ChartNumbers } from './chart-numbers';

const WIDTH = 600;
const HEIGHT = 200;
/** Room above the highest point. */
const TOP = 10;

type Series = { name: string; values: Array<number> };

/** A period next to the one before, both growing from its first day. */
export function GrowthChart({
   caption,
   current,
   previous,
   nameOf,
   format,
   className,
}: {
   caption: string;
   current: Series;
   previous: Series;
   /** What a point is called. */
   nameOf: (index: number) => string;
   format: (value: number) => string;
   className?: string;
}) {
   const gradientId = useId();
   const [pointed, setPointed] = useState<number | null>(null);
   const steps =
      Math.max(2, current.values.length, previous.values.length) - 1;
   const max = Math.max(1, ...current.values, ...previous.values);
   const last = current.values.length - 1;
   const shown = pointed ?? last;
   const dot = Math.min(shown, last);

   const x = (index: number) => index / steps;
   const y = (value: number) => 1 - (value / max) * (1 - TOP / HEIGHT);
   const lineOf = ({ values }: Series) =>
      values
         .map((value, i) => `${i ? 'L' : 'M'}${x(i) * WIDTH},${y(value) * HEIGHT}`)
         .join('');
   const textOf = ({ values }: Series, index: number) =>
      index < values.length ? format(values[index]) : '–';

   const point = (e: React.PointerEvent) => {
      const box = e.currentTarget.getBoundingClientRect();
      const share = (e.clientX - box.left) / box.width;

      setPointed(Math.round(Math.max(0, Math.min(1, share)) * steps));
   };

   return (
      <figure className={cn('relative flex flex-col', className)}>
         <figcaption
            aria-hidden
            className="mb-3 flex flex-wrap gap-x-3 gap-y-1 text-sm"
         >
            <Legend name={current.name} className="bg-chart">
               {textOf(current, shown)}
            </Legend>
            <Legend name={previous.name} className="bg-foreground/30">
               {textOf(previous, shown)}
            </Legend>
            <span className="ml-auto text-muted-foreground">
               {nameOf(shown)}
            </span>
         </figcaption>
         <div
            aria-hidden
            className="relative min-h-0 flex-1 border-b"
            onPointerMove={point}
            onPointerLeave={() => setPointed(null)}
         >
            <svg
               viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
               preserveAspectRatio="none"
               className="absolute inset-0 size-full overflow-visible fill-none stroke-2 [&_path]:[vector-effect:non-scaling-stroke]"
            >
               <linearGradient
                  id={gradientId}
                  x2="0"
                  y2="1"
                  className="text-chart"
               >
                  <stop stopColor="currentColor" stopOpacity="0.2" />
                  <stop offset="1" stopColor="currentColor" stopOpacity="0" />
               </linearGradient>
               <path
                  d={`${lineOf(current)}V${HEIGHT}H0Z`}
                  fill={`url(#${gradientId})`}
               />
               <path d={lineOf(previous)} className="stroke-foreground/30" />
               <path d={lineOf(current)} className="stroke-chart" />
            </svg>
            {pointed === null ? null : (
               <span
                  className="absolute inset-y-0 w-px bg-foreground/30"
                  style={{ left: `${x(pointed) * 100}%` }}
               />
            )}
            {dot < 0 ? null : (
               <span
                  className="absolute size-2.5 -translate-1/2 rounded-full bg-chart ring-2 ring-background"
                  style={{
                     left: `${x(dot) * 100}%`,
                     top: `${y(current.values[dot]) * 100}%`,
                  }}
               />
            )}
         </div>
         <ChartNumbers
            caption={caption}
            rows={current.values.map((value, i) => ({
               name: nameOf(i),
               text: `${current.name} ${format(value)}, ${previous.name} ${textOf(previous, i)}`,
            }))}
         />
      </figure>
   );
}

const Legend = ({
   name,
   className,
   children,
}: {
   name: string;
   className: string;
   children: string;
}) => (
   <span className="inline-flex items-center gap-2">
      <span className={cn('h-0.5 w-3 rounded-full', className)} />
      <span className="font-medium tabular-nums">{children}</span>
      <span className="text-muted-foreground">{name}</span>
   </span>
);
