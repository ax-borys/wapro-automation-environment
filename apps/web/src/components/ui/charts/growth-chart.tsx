'use client';

import { useId, useRef, useState } from 'react';
import { useMotion } from '@/hooks/use-motion';
import { useShown } from '@/hooks/use-rows';
import { cn } from '@/lib/utils';
import { Count } from '../count';
import { ChartNumbers } from './chart-numbers';

const WIDTH = 600;
const HEIGHT = 200;
/** Room above the highest point. */
const TOP = 10;

type Series = { name: string; values: Array<number> };

/** From the top, as a share of the height. */
const topOf = (share: number) => 1 - share * (1 - TOP / HEIGHT);

/** The lines between points, each a share of the highest one. */
const lineOf = (shares: Array<number>, steps: number) =>
   shares
      .map(
         (share, i) =>
            `${i ? 'L' : 'M'}${(i / steps) * WIDTH},${topOf(share) * HEIGHT}`,
      )
      .join('');

const areaOf = (line: string) => `${line}V${HEIGHT}H0Z`;
const moveDot = (share: number) => `translateY(${topOf(share) * 100}%)`;

const pointName = (series: 'current' | 'previous', index: number) =>
   `${series} ${index}`;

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
   const shares = {
      current: current.values.map((value) => value / max),
      previous: previous.values.map((value) => value / max),
   };
   const textOf = ({ values }: Series, index: number) =>
      index < values.length ? format(values[index]) : '–';

   const currentRef = useRef<SVGPathElement>(null);
   const areaRef = useRef<SVGPathElement>(null);
   const previousRef = useRef<SVGPathElement>(null);
   const dotRef = useRef<HTMLSpanElement>(null);
   // Another month is other data.
   const shownPoints = useShown(`${current.name} ${previous.name}`);
   const shownAmounts = useShown(
      `${current.name} ${previous.name} ${pointed ?? 'latest'}`,
   );

   useMotion(
      {
         to: Object.fromEntries(
            (['current', 'previous'] as const).flatMap((series) =>
               shares[series].map((share, i) => [pointName(series, i), share]),
            ),
         ),
         shown: shownPoints,
         // A new day starts without sales: as high as the day before.
         startOf: () =>
            current.values
               .map((_, i) => shownPoints.get(pointName('current', i)))
               .findLast((share) => share !== undefined) ?? 0,
      },
      (values) => {
         const lineNow = (series: keyof typeof shares) =>
            lineOf(
               shares[series].map((_, i) => values[pointName(series, i)]),
               steps,
            );
         const line = lineNow('current');

         currentRef.current?.setAttribute('d', line);
         areaRef.current?.setAttribute('d', areaOf(line));
         previousRef.current?.setAttribute('d', lineNow('previous'));

         if (dotRef.current) {
            dotRef.current.style.transform = moveDot(
               values[pointName('current', dot)],
            );
         }
      },
   );

   const amountOf = (series: 'current' | 'previous') => {
      const value = { current, previous }[series].values.at(shown);

      return value === undefined ? (
         '–'
      ) : (
         <Count
            value={value}
            textOf={format}
            shown={shownAmounts}
            name={series}
         />
      );
   };

   const point = (e: React.PointerEvent) => {
      const box = e.currentTarget.getBoundingClientRect();
      const share = (e.clientX - box.left) / box.width;

      setPointed(Math.round(Math.max(0, Math.min(1, share)) * steps));
   };

   return (
      <figure className={cn('relative flex flex-col', className)}>
         {/* One under the other, so longer amounts don't move anything. */}
         <figcaption
            aria-hidden
            className="mb-3 flex items-end justify-between gap-3 text-sm"
         >
            <span className="flex flex-col gap-1">
               <Legend name={current.name} className="bg-chart">
                  {amountOf('current')}
               </Legend>
               <Legend name={previous.name} className="bg-foreground/30">
                  {amountOf('previous')}
               </Legend>
            </span>
            <span className="text-muted-foreground">{nameOf(shown)}</span>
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
                  ref={areaRef}
                  d={areaOf(lineOf(shares.current, steps))}
                  fill={`url(#${gradientId})`}
               />
               <path
                  ref={previousRef}
                  d={lineOf(shares.previous, steps)}
                  className="stroke-foreground/30"
               />
               <path
                  ref={currentRef}
                  d={lineOf(shares.current, steps)}
                  className="stroke-chart"
               />
            </svg>
            {pointed === null ? null : (
               <span
                  className="absolute inset-y-0 w-px bg-foreground/30"
                  style={{ left: `${x(pointed) * 100}%` }}
               />
            )}
            {dot < 0 ? null : (
               // As high as the chart, so it can be moved by a share of it.
               <span
                  ref={dotRef}
                  className="pointer-events-none absolute inset-0"
                  style={{ transform: moveDot(shares.current[dot]) }}
               >
                  <span
                     className="absolute size-2.5 -translate-1/2 rounded-full bg-chart ring-2 ring-background"
                     style={{ left: `${x(dot) * 100}%` }}
                  />
               </span>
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
   children: React.ReactNode;
}) => (
   <span className="inline-flex items-center gap-2">
      <span className={cn('h-0.5 w-3 rounded-full', className)} />
      <span className="font-medium tabular-nums">{children}</span>
      <span className="text-muted-foreground">{name}</span>
   </span>
);
