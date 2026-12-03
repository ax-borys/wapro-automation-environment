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
import { OrderModel, useCancelOrders, useOrdersStore } from '@/entities/order';
import { ProhibitIcon } from '@phosphor-icons/react/dist/ssr';
import { isCancellable } from '@wae/kernel';
import { EllipsisVerticalIcon } from 'lucide-react';
import { useShallow } from 'zustand/shallow';

export function GroupOrdersActions({
   orderIds,
}: {
   orderIds: OrderModel['id'][];
}) {
   const orders = useOrdersStore(
      useShallow((s) =>
         Object.values(s.orders).filter((order) => orderIds.includes(order.id)),
      ),
   );

   const cancelOrders = useCancelOrders();
   const cancellableOrders = orders.filter(({ original }) =>
      isCancellable(original),
   );
   const everyIsCancellable =
      orders.length > 0 && orders.length === cancellableOrders.length;
   const atLeastOneIsCancellable = cancellableOrders.length > 0;

   return (
      <DropdownMenu>
         <DropdownMenuTrigger asChild>
            <Button
               variant={'ghost'}
               className="focus-visible:outline-none focus-visible:ring-0 border-0"
            >
               <EllipsisVerticalIcon />
            </Button>
         </DropdownMenuTrigger>
         <DropdownMenuContent onChange={() => {}} className="min-w-40">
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
                     cancelOrders(
                        orders
                           .filter(({ original }) => isCancellable(original))
                           .map((order) => order.id),
                     )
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
