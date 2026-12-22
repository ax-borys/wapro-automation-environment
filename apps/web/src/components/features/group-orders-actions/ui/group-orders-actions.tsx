import { Button } from '@/components/ui/button';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuGroup,
   DropdownMenuTrigger,
   DropdownMenuLabel,
   DropdownMenuItem,
   DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import type { OrderModel } from '@/entities/order';
import { useOrderChanges, useOrdersStore } from '@/entities/order';
import { ProhibitIcon } from '@phosphor-icons/react/dist/ssr';
import { canMoveOrder } from '@wae/kernel';
import { EllipsisVerticalIcon } from 'lucide-react';
import { useShallow } from 'zustand/shallow';

export function GroupOrdersActions({
   orderIds,
}: {
   orderIds: Array<OrderModel['id']>;
}) {
   const orders = useOrdersStore(
      useShallow((s) =>
         Object.values(s.orders).filter((order) => orderIds.includes(order.id)),
      ),
   );

   const { cancel } = useOrderChanges();
   const cancellableOrders = orders.filter(({ original }) =>
      canMoveOrder(original, 'cancel'),
   );
   const atLeastOneIsCancellable = cancellableOrders.length > 0;

   return (
      <DropdownMenu>
         <DropdownMenuTrigger asChild>
            <Button
               aria-label="Actions for selected orders"
               variant={'ghost'}
               className="focus-visible:outline-none focus-visible:ring-0 border-0"
            >
               <EllipsisVerticalIcon />
            </Button>
         </DropdownMenuTrigger>
         <DropdownMenuContent className="min-w-40">
            <DropdownMenuGroup>
               <DropdownMenuLabel className="flex items-center gap-1">
                  Actions
               </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
               <DropdownMenuItem
                  disabled={!atLeastOneIsCancellable}
                  variant={atLeastOneIsCancellable ? 'destructive' : 'default'}
                  onSelect={() =>
                     void cancel(cancellableOrders.map((order) => order.id))
                  }
               >
                  <ProhibitIcon />
                  Cancel
               </DropdownMenuItem>
            </DropdownMenuGroup>
         </DropdownMenuContent>
      </DropdownMenu>
   );
}
