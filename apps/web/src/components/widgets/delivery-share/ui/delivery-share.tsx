'use client';

import { BoardCell, BoardCellHeader } from '@/components/ui/board';
import { Meter } from '@/components/ui/charts';
import { useOverview } from '@/entities/overview';

export function DeliveryShare({ className }: { className?: string }) {
   const { deliveries } = useOverview();
   const total = deliveries.reduce((sum, { orders }) => sum + orders, 0);

   return (
      <BoardCell className={className}>
         <BoardCellHeader
            title="How orders leave"
            href="/integrations/allegro/delivery-methods"
         >
            this month
         </BoardCellHeader>
         <ul className="mt-2 flex flex-1 flex-col justify-around gap-2 text-sm">
            {deliveries.map(({ name, orders }) => (
               <li key={name} className="flex flex-col gap-1">
                  <span className="flex justify-between gap-3">
                     <span className="truncate">{name}</span>
                     <span className="tabular-nums">
                        {Math.round((orders / total) * 100)}%
                     </span>
                  </span>
                  <Meter value={orders} max={deliveries[0].orders} label={name} />
               </li>
            ))}
         </ul>
      </BoardCell>
   );
}
