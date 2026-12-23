import { HandCoinsIcon } from '@phosphor-icons/react';
import { formatGrosze } from '@wae/lib';
import { format } from 'date-fns';
import type { OrderModel } from '@/entities/order';
import { groupRefunds } from '@/entities/order';
import { Item, ItemContent, ItemGroup, ItemMedia } from '../item';

/** The money given back, one box for what was refunded together. */
export function OrderCardRefunds({ order }: { order: OrderModel['original'] }) {
   if (!order.refunds.length) {
      return null;
   }

   const titles = new Map(order.positions.map((p) => [p.id, p.title]));

   return (
      <ItemGroup className="gap-2">
         {groupRefunds(order.refunds).map((refunds) => (
            <Item
               key={refunds[0].id}
               variant="outline"
               size="xs"
               className="flex-nowrap items-start"
            >
               <ItemMedia variant="icon">
                  <HandCoinsIcon />
               </ItemMedia>
               <ItemContent className="min-w-0 gap-1">
                  <div className="flex items-baseline gap-2 text-sm">
                     <span className="font-medium">Refund</span>
                     <span className="text-xs text-muted-foreground">
                        {format(refunds[0].createdAt, 'd MMM, HH:mm')}
                     </span>
                     <span className="ml-auto font-semibold tabular-nums">
                        {formatGrosze(
                           refunds.reduce((sum, r) => sum + r.amount, 0),
                        )}
                     </span>
                  </div>
                  <ul className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                     {refunds.map(({ id, positionId, quantity, amount }) => (
                        <li key={id} className="flex justify-between gap-4">
                           <span className="truncate">
                              {quantity === null ? null : `${quantity} × `}
                              {positionId
                                 ? titles.get(positionId)
                                 : 'Compensation'}
                           </span>
                           {/* A single amount is already the total above. */}
                           {refunds.length > 1 ? (
                              <span className="shrink-0 tabular-nums">
                                 {formatGrosze(amount)}
                              </span>
                           ) : null}
                        </li>
                     ))}
                  </ul>
               </ItemContent>
            </Item>
         ))}
      </ItemGroup>
   );
}
