'use client';

import { useMovingParts } from '@/hooks/use-motion';
import { useShown } from '@/hooks/use-rows';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from '../tooltip';
import { ChartNumbers } from './chart-numbers';

export type HeatMapRow = {
   name: string;
   cells: Array<{
      name: string;
      value: number;
      /** The value in words. */
      text: string;
      /** Under the axis. null = no room for it. */
      tick: string | null;
   }>;
};

/** An empty cell is still there. */
const opacityOf = (share: number) => 0.06 + share * 0.94;

/** The higher the value, the stronger the colour. */
export function HeatMap({
   caption,
   rows,
   className,
}: {
   caption: string;
   rows: Array<HeatMapRow>;
   className?: string;
}) {
   const max = Math.max(
      1,
      ...rows.flatMap(({ cells }) => cells.map(({ value }) => value)),
   );
   const cellRef = useMovingParts(
      {
         to: Object.fromEntries(
            rows.flatMap((row) =>
               row.cells.map(({ name, value }) => [
                  `${row.name} ${name}`,
                  value / max,
               ]),
            ),
         ),
         shown: useShown(caption),
      },
      (cell, share) => {
         cell.style.opacity = String(opacityOf(share));
      },
   );

   return (
      <figure className={cn('relative flex flex-col gap-1', className)}>
         <div aria-hidden className="flex flex-1 flex-col gap-0.5">
            {rows.map((row) => (
               <div key={row.name} className="flex min-h-4 flex-1 gap-0.5">
                  <span className="flex w-8 items-center text-xs text-muted-foreground">
                     {row.name}
                  </span>
                  {row.cells.map(({ name, value, text }) => (
                     <Tooltip key={name}>
                        <TooltipTrigger asChild>
                           <span className="relative flex-1 outline-offset-1 outline-chart hover:outline-2">
                              <span
                                 ref={cellRef(`${row.name} ${name}`)}
                                 className="absolute inset-0 rounded-[3px] bg-chart"
                                 style={{ opacity: opacityOf(value / max) }}
                              />
                           </span>
                        </TooltipTrigger>
                        <TooltipContent>
                           <span className="font-semibold">{text}</span>
                           {row.name}, {name}
                        </TooltipContent>
                     </Tooltip>
                  ))}
               </div>
            ))}
         </div>
         <div aria-hidden className="flex gap-0.5 pl-8.5">
            {rows[0]?.cells.map(({ name, tick }) => (
               <span
                  key={name}
                  className="w-0 flex-1 text-xs whitespace-nowrap text-muted-foreground tabular-nums"
               >
                  {tick}
               </span>
            ))}
         </div>
         <ChartNumbers
            caption={caption}
            rows={rows.map(({ name, cells }) => ({
               name,
               text: cells.map((cell) => `${cell.name} ${cell.text}`).join(', '),
            }))}
         />
      </figure>
   );
}
