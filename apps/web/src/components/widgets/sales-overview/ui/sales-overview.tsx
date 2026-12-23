'use client';

import { useOverview, usePeriodStore } from '@/entities/overview';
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
   const overview = useOverview();
   const period = usePeriodStore((s) => s.period);
   const pointing = usePointing<FigureId>('sales');

   return (
      <>
         {figuresOf(overview, period).map((figure) => (
            <FigureCell
               key={figure.id}
               figure={figure}
               isPointed={figure.id === pointing.id}
               className={figureClassName}
               {...pointing.on(figure.id)}
               onFocus={() => pointing.point(figure.id)}
            />
         ))}
         <FigureChart
            id={pointing.id}
            overview={overview}
            period={period}
            className={chartClassName}
         />
      </>
   );
}
