'use client';

import { useMovingParts } from '@/hooks/use-motion';
import { useShown } from '@/hooks/use-rows';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from '../tooltip';
import { ChartNumbers } from './chart-numbers';

export type ChartColumn = {
   /** Also says which column of an earlier answer it was. */
   name: string;
   value: number;
   /** The value in words. */
   text: string;
   /** Under the axis. null = no room for it. */
   tick: string | null;
   /** Stands out from the rest. */
   isCurrent: boolean;
};

/** A column has its full height, and is moved down until only its part shows. */
const moveDown = (share: number) => `translateY(${(1 - share) * 100}%)`;

/** One series over time. */
export function ColumnsChart({
   caption,
   columns,
   group,
   className,
}: {
   caption: string;
   columns: Array<ChartColumn>;
   /** What the columns are of. Only those of the same group move. */
   group: string;
   className?: string;
}) {
   const max = Math.max(1, ...columns.map(({ value }) => value));
   const barRef = useMovingParts(
      {
         to: Object.fromEntries(
            columns.map(({ name, value }) => [name, value / max]),
         ),
         shown: useShown(group),
         // A new day.
         startOf: () => 0,
      },
      (bar, share) => {
         bar.style.transform = moveDown(share);
      },
   );

   return (
      <figure className={cn('relative flex flex-col', className)}>
         <div aria-hidden className="flex min-h-0 flex-1 border-b">
            {columns.map(({ name, value, text, isCurrent }) => (
               <Tooltip key={name}>
                  <TooltipTrigger asChild>
                     <div className="group flex min-w-0 flex-1 justify-center overflow-hidden px-px">
                        <div
                           ref={barRef(name)}
                           className={cn(
                              'h-full w-full max-w-6 rounded-t-sm transition-colors',
                              isCurrent
                                 ? 'bg-chart'
                                 : 'bg-chart/30 group-hover:bg-chart/50',
                           )}
                           style={{ transform: moveDown(value / max) }}
                        />
                     </div>
                  </TooltipTrigger>
                  <TooltipContent>
                     <span className="font-semibold">{text}</span>
                     {name}
                  </TooltipContent>
               </Tooltip>
            ))}
         </div>
         <div aria-hidden className="mt-1.5 flex h-4">
            {columns.map(({ name, tick }) => (
               // A tick is wider than its column, so it hangs over both sides.
               <span key={name} className="flex w-0 flex-1 justify-center">
                  <span className="shrink-0 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                     {tick}
                  </span>
               </span>
            ))}
         </div>
         <ChartNumbers caption={caption} rows={columns} />
      </figure>
   );
}
