'use client';

import { BoardCell, BoardCellHeader } from '@/components/ui/board';
import { HeatMap } from '@/components/ui/charts';
import { useOverview } from '@/entities/overview';
import { plural } from '@/lib/format';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** Hardly anyone orders at night, so it isn't shown. */
const FIRST_HOUR = 7;
const TICK_EVERY = 4;

export function BuyingHours({ className }: { className?: string }) {
   const {
      overview: { ordersByHour },
      isLoading,
   } = useOverview();
   const rows = ordersByHour.map((hours, weekday) => ({
      name: WEEKDAYS[weekday],
      cells: hours.slice(FIRST_HOUR).map((orders, i) => {
         const hour = FIRST_HOUR + i;

         return {
            name: `${hour}:00–${hour + 1}:00`,
            value: orders,
            text: plural(orders, 'order'),
            // The last one would hang over the edge.
            tick: i % TICK_EVERY || hour === 23 ? null : `${hour}:00`,
         };
      }),
   }));

   return (
      <BoardCell className={className} aria-busy={isLoading}>
         <BoardCellHeader title="When buyers order">last 4 weeks</BoardCellHeader>
         <HeatMap
            caption="Orders by weekday and hour, last 4 weeks"
            rows={rows}
            className="mt-2 flex-1"
         />
      </BoardCell>
   );
}
