'use client';

import { useTasks } from '@/entities/order';
import { useOverview, usePeriodStore } from '@/entities/overview';
import { useNow } from '@/hooks/use-now';
import { usePointing } from '@/hooks/use-pointing';
import type { FigureId } from '../model/figures';
import { figuresOf } from '../model/figures';
import { FigureCell } from './figure-cell';
import { FigureChart } from './figure-chart';

/**
 * Six figures, and a chart of the one that's pointed at. They're separate
 * cells of the board, so that other widgets can stand next to the chart.
 */
export function SalesOverview({
   figureClassName,
   chartClassName,
}: {
   figureClassName?: string;
   chartClassName?: string;
}) {
   const { overview, isLoading } = useOverview();
   const period = usePeriodStore((s) => s.period);
   const tasks = useTasks(useNow(true, 60_000));
   const pointing = usePointing<FigureId>('sales');
   const toSend =
      tasks && tasks.filter(({ kind }) => kind === 'send').length;

   return (
      <>
         {figuresOf(overview, period, toSend).map((figure) => (
            <FigureCell
               key={figure.id}
               figure={figure}
               isLoading={isLoading}
               isPointed={figure.id === pointing.id}
               period={period}
               className={figureClassName}
               {...pointing.on(figure.id)}
               onFocus={() => pointing.point(figure.id)}
            />
         ))}
         <FigureChart
            id={pointing.id}
            overview={overview}
            period={period}
            isLoading={isLoading}
            className={chartClassName}
         />
      </>
   );
}
