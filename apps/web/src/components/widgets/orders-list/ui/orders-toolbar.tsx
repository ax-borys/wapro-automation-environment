import { ArrowsClockwiseIcon, ReceiptIcon } from '@phosphor-icons/react';
import { GroupOrdersActions } from '@/components/features/group-orders-actions';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';
import {
   Toolbar,
   ToolbarGroup,
   ToolbarSearchbar,
} from '@/components/ui/toolbar';
import {
   Tooltip,
   TooltipContent,
   TooltipTrigger,
} from '@/components/ui/tooltip';
import type { OrderModel } from '@/entities/order';
import {
   getOrderStage,
   useOrdersStore,
   useRecordOrders,
} from '@/entities/order';
import { cn } from '@/lib/utils';
import { RequiredDocumentTypeFilter } from './required-document-type-filter';

const noFormRestore = { autoComplete: 'off' };

/** Selecting and recording the page's orders, search, filter and refresh. */
export function OrdersToolbar({
   orders,
   ordersOfCurrentPage,
   search,
   onSearch,
   isPulling,
   onPull,
}: {
   /** The whole list, whatever the filter, search or page. */
   orders: Array<OrderModel>;
   ordersOfCurrentPage: Array<OrderModel>;
   search: string;
   onSearch: (value: string) => void;
   isPulling: boolean;
   onPull: () => void;
}) {
   const setSelected = useOrdersStore((s) => s.setSelected);
   const recordOrders = useRecordOrders();

   const invoiceCount = orders.filter(
      ({ original }) => original.requiredDocumentType === 'INVOICE',
   ).length;
   // Cancelled orders never get a document, so they don't count as left to do.
   const activeOrders = orders.filter(
      ({ original }) => original.status !== 'CANCELLED',
   );
   const recordedCount = activeOrders.filter(
      ({ original }) => original.status !== 'PENDING',
   ).length;

   const idsOfCurrentPage = ordersOfCurrentPage.map((order) => order.id);
   const selectedOrders = ordersOfCurrentPage.filter(
      (order) => order.isSelected,
   );
   const isSelectedAll =
      selectedOrders.length > 0 &&
      selectedOrders.length === ordersOfCurrentPage.length;
   const toggleAll = () => setSelected(idsOfCurrentPage, !isSelectedAll);

   const readySelectedIds = selectedOrders
      .filter((order) => getOrderStage(order) === 'ready')
      .map((order) => order.id);

   return (
      <Toolbar className="gap-4">
         {/* Equal sides centre the search when there is room for it. */}
         <ToolbarGroup className="flex-1">
            <label className="flex items-center gap-3 cursor-pointer">
               <Checkbox
                  checked={isSelectedAll}
                  onCheckedChange={toggleAll}
                  className="cursor-pointer"
               />
               <span className="select-none text-muted-foreground text-sm whitespace-nowrap">
                  Select page
               </span>
            </label>
            {selectedOrders.length ? (
               <>
                  <Separator
                     orientation="vertical"
                     className="h-4 translate-y-2"
                  />
                  <span className="text-muted-foreground text-sm">
                     {selectedOrders.length}
                  </span>
                  <Separator
                     orientation="vertical"
                     className="h-4 translate-y-2"
                  />
                  <Button
                     size={'sm'}
                     variant={'ghost'}
                     className="cursor-pointer"
                     onClick={() => void recordOrders(readySelectedIds)}
                     disabled={!readySelectedIds.length}
                  >
                     <ReceiptIcon /> Record selected
                     {readySelectedIds.length !== selectedOrders.length ? (
                        <span className="text-muted-foreground tabular-nums">
                           ({readySelectedIds.length} ready)
                        </span>
                     ) : null}
                  </Button>
               </>
            ) : null}
         </ToolbarGroup>
         <ToolbarGroup className="min-w-0">
            <ToolbarSearchbar
               value={search}
               onSearch={onSearch}
            />
         </ToolbarGroup>
         <ToolbarGroup className="flex-1 justify-end">
            <RequiredDocumentTypeFilter
               counts={{
                  ALL: orders.length,
                  RECEIPT: orders.length - invoiceCount,
                  INVOICE: invoiceCount,
               }}
            />
            <span className="text-muted-foreground text-sm whitespace-nowrap tabular-nums">
               {recordedCount}/{activeOrders.length} recorded
            </span>
            <Tooltip>
               <TooltipTrigger asChild>
                  <Button
                     {...noFormRestore}
                     size="icon"
                     variant="ghost"
                     className="cursor-pointer"
                     aria-label="Refresh orders"
                     aria-busy={isPulling}
                     disabled={isPulling}
                     onClick={onPull}
                  >
                     <ArrowsClockwiseIcon
                        className={cn(isPulling && 'animate-spin')}
                     />
                  </Button>
               </TooltipTrigger>
               <TooltipContent>Refresh orders</TooltipContent>
            </Tooltip>
            <GroupOrdersActions
               orderIds={selectedOrders.map((order) => order.id)}
            />
         </ToolbarGroup>
      </Toolbar>
   );
}
