import type { Overview } from '@wae/contract';
import type { Period } from '@wae/kernel';
import { BoardCell, BoardCellHeader } from '@/components/ui/board';
import { ColumnsChart, GrowthChart } from '@/components/ui/charts';
import { useIsMounted } from '@/hooks/use-is-mounted';
import { formatZloty } from '@/lib/format';
import { cn } from '@/lib/utils';
import { columnsChartOf, salesByMonthOf } from '../model/charts';
import type { FigureId } from '../model/figures';

const growthClassName = 'mt-2 min-h-40 flex-1';

/** How the figure got there. */
export function FigureChart({
   id,
   overview,
   period,
   isLoading,
   className,
}: {
   id: FigureId;
   overview: Overview;
   period: Period;
   isLoading: boolean;
   className?: string;
}) {
   const isMounted = useIsMounted();
   const cell = {
      className,
      'aria-busy': isLoading,
   };

   if (!isMounted) {
      // The page is prerendered, and the build doesn't know the days.
      return (
         <BoardCell {...cell}>
            <div className="min-h-6" />
            <div className={growthClassName} />
         </BoardCell>
      );
   }

   if (id === 'sales') {
      const { current, previous } = salesByMonthOf(overview);
      const title = `${current.name} against ${previous.name}`;

      return (
         <BoardCell {...cell}>
            <BoardCellHeader title={title} />
            <GrowthChart
               caption={`Sales so far, ${title}`}
               current={current}
               previous={previous}
               nameOf={(i) => (i ? `Days 1–${i + 1}` : 'Day 1')}
               format={formatZloty}
               className={cn(
                  growthClassName,
                  isLoading && 'text-muted-foreground',
               )}
            />
         </BoardCell>
      );
   }

   const { title, columns } = columnsChartOf(id, overview, period);

   return (
      <BoardCell {...cell}>
         <BoardCellHeader title={title} />
         <ColumnsChart
            caption={title}
            columns={columns}
            group={`${id} ${period}`}
            className="mt-3 min-h-32 flex-1"
         />
      </BoardCell>
   );
}
