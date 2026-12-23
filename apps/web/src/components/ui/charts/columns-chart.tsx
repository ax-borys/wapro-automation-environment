import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from '../tooltip';
import { ChartNumbers } from './chart-numbers';

export type ChartColumn = {
   name: string;
   value: number;
   /** The value in words. */
   text: string;
   /** Under the axis. null = no room for it. */
   tick: string | null;
   /** Stands out from the rest. */
   isCurrent: boolean;
};

/** One series over time. */
export function ColumnsChart({
   caption,
   columns,
   className,
}: {
   caption: string;
   columns: Array<ChartColumn>;
   className?: string;
}) {
   const max = Math.max(1, ...columns.map(({ value }) => value));

   return (
      <figure className={cn('relative flex flex-col', className)}>
         <div aria-hidden className="flex min-h-0 flex-1 border-b">
            {columns.map(({ name, value, text, isCurrent }) => (
               <Tooltip key={name}>
                  <TooltipTrigger asChild>
                     <div className="group flex min-w-0 flex-1 items-end justify-center px-px">
                        <div
                           className={cn(
                              'w-full max-w-6 rounded-t-sm transition-colors',
                              isCurrent
                                 ? 'bg-chart'
                                 : 'bg-chart/30 group-hover:bg-chart/50',
                           )}
                           style={{ height: `${(value / max) * 100}%` }}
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
