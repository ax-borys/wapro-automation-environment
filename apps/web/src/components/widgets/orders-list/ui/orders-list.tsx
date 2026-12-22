'use client';

import { Separator } from '@/components/ui/separator';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import {
   ArrowsClockwiseIcon,
   NotebookIcon,
   ReceiptIcon,
   SmileyIcon,
   WarningIcon,
} from '@phosphor-icons/react';
import type { OrderModel } from '@/entities/order';
import {
   followingFiscalNumbers,
   getOrderStage,
   useOrdersStore,
   useRecordOrders,
} from '@/entities/order';
import { useEffect, useMemo, useRef } from 'react';
import { CachedScrollWrapper } from '@/components/ui/cached-scroll-wrapper';
import { Order } from '@/components/widgets/order';
import { useOrdersListStore } from '../model/store';
import { usePullOrders } from '../model/use-pull-orders';
import { useRecordAndFollow } from '../model/use-record-and-follow';
import {
   RECORD_SHORTCUT,
   useRecordShortcut,
} from '../model/use-record-shortcut';
import { RequiredDocumentTypeFilter } from './required-document-type-filter';
import { useDataTable } from '@/hooks/use-data-table';
import { columns } from './columns';
import {
   Empty,
   EmptyDescription,
   EmptyHeader,
   EmptyMedia,
   EmptyTitle,
} from '@/components/ui/empty';
import {
   Toolbar,
   ToolbarGroup,
   ToolbarPaginationPanel,
   ToolbarSearchbar,
} from '@/components/ui/toolbar';
import { Spinner } from '@/components/ui/spinner';
import {
   Tooltip,
   TooltipContent,
   TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { GroupOrdersActions } from '@/components/features/group-orders-actions';

const noFormRestore = { autoComplete: 'off' };

const NO_IDS: Array<OrderModel['id']> = [];

/** The orders to work through: pending ones, and what was finished today. */
export function OrdersList() {
   const orders = useOrdersStore((s) => s.orders);
   const setSelected = useOrdersStore((s) => s.setSelected);
   const setDraft = useOrdersStore((s) => s.setDraft);
   const orderIds = useOrdersListStore((s) => s.orderIds);
   const documentType = useOrdersListStore((s) => s.documentType);

   const { pull, isPulling, failedChannels } = usePullOrders();
   const recordOrders = useRecordOrders();

   // Same array while the orders are unchanged, so the table keeps its state.
   const allOrders = useMemo(
      () => (orderIds ?? NO_IDS).map((id) => orders[id]),
      [orderIds, orders],
   );
   const filteredOrders = useMemo(
      () =>
         documentType === 'ALL'
            ? allOrders
            : allOrders.filter(
                 ({ original }) =>
                    original.requiredDocumentType === documentType,
              ),
      [allOrders, documentType],
   );

   // Toolbar numbers cover the whole list, whatever the filter, search or page.
   const invoiceCount = allOrders.filter(
      ({ original }) => original.requiredDocumentType === 'INVOICE',
   ).length;
   // Cancelled orders never get a document, so they don't count as left to do.
   const activeOrders = allOrders.filter(
      ({ original }) => original.status !== 'CANCELLED',
   );
   const recordedCount = activeOrders.filter(
      ({ original }) => original.status !== 'PENDING',
   ).length;

   const { table, globalFilter, setGlobalFilter } = useDataTable(
      filteredOrders,
      columns,
      {
         autoResetPageIndex: false,
         pagination: { pageSize: 20 },
         resetPaginationDeps: [documentType],
      },
   );

   const { pageIndex } = table.state.pagination;
   const lastPageIndex = Math.max(table.getPageCount() - 1, 0);

   // A pull can shorten the list: don't stay on a page that no longer exists.
   useEffect(() => {
      if (pageIndex > lastPageIndex) {
         table.setPageIndex(lastPageIndex);
      }
   }, [table, pageIndex, lastPageIndex]);

   const ordersOfCurrentPage = table
      .getRowModel()
      .rows.map((row) => orders[row.original.id]);

   // Each filter and page keeps its own scroll position.
   const listKey = `pending-orders-${documentType}-${pageIndex}`;
   const scrollerRef = useRef<HTMLDivElement>(null);

   const recordAndFollow = useRecordAndFollow({
      scrollerRef,
      orders: ordersOfCurrentPage,
      listKey,
   });
   const recordShortcut = useRecordShortcut({
      scrollerRef,
      orders: ordersOfCurrentPage,
      onRecord: recordAndFollow,
   });

   const numberFollowingOrders = (id: OrderModel['id'], value: number) => {
      for (const next of followingFiscalNumbers(filteredOrders, id, value)) {
         setDraft(next.id, { fiscalNumber: next.fiscalNumber });
      }
   };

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
      <div className="flex-1 min-h-0 flex flex-col">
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
                  value={globalFilter}
                  onSearch={(value) => setGlobalFilter(value)}
               />
            </ToolbarGroup>
            <ToolbarGroup className="flex-1 justify-end">
               <RequiredDocumentTypeFilter 
                  counts={{
                     ALL: allOrders.length,
                     RECEIPT: allOrders.length - invoiceCount,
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
                        onClick={pull}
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
         {failedChannels.length ? (
            <div
               role="alert"
               className="flex shrink-0 items-start gap-2 border-b border-destructive/40 bg-destructive/5 px-6 py-2 text-sm"
            >
               <WarningIcon className="mt-0.5 size-4 shrink-0 text-destructive" />
               <ul>
                  {failedChannels.map(({ channel, error }) => (
                     <li key={channel}>
                        {channel}: new orders couldn’t be loaded. {error}
                     </li>
                  ))}
               </ul>
            </div>
         ) : null}
         <CachedScrollWrapper
            ref={scrollerRef}
            cacheKey={listKey}
            className="overflow-y-scroll min-h-0 flex-1"
         >
            {orderIds === null && !isPulling ? (
               <Empty className="w-full">
                  <EmptyHeader>
                     <EmptyMedia variant="icon">
                        <WarningIcon />
                     </EmptyMedia>
                     <EmptyTitle>Couldn’t load orders</EmptyTitle>
                     <EmptyDescription>
                        Use the refresh button above to try again.
                     </EmptyDescription>
                  </EmptyHeader>
               </Empty>
            ) : orderIds === null ? (
               <Empty className="w-full">
                  <EmptyHeader>
                     <EmptyMedia variant="icon">
                        <Spinner />
                     </EmptyMedia>
                     <EmptyTitle className="shimmer">
                        Loading orders...
                     </EmptyTitle>
                     <EmptyDescription>
                        Automata is getting the orders of your sales channels.
                     </EmptyDescription>
                  </EmptyHeader>
               </Empty>
            ) : !allOrders.length ? (
               <Empty className="w-full">
                  <EmptyHeader>
                     <EmptyMedia variant="icon">
                        <SmileyIcon />
                     </EmptyMedia>
                     <EmptyTitle>No orders to record</EmptyTitle>
                     <EmptyDescription>
                        New orders are checked for every few minutes. Use the
                        refresh button above to check now.
                     </EmptyDescription>
                  </EmptyHeader>
               </Empty>
            ) : ordersOfCurrentPage.length ? (
               <div className="flex flex-col gap-4 p-0">
                  {ordersOfCurrentPage.map((order) => (
                     <div
                        key={order.id}
                        {...recordShortcut.getOrderProps(order.id)}
                     >
                        <Order
                           id={order.id}
                           isSelectable
                           onRecord={() => recordAndFollow(order.id)}
                           recordShortcut={{
                              key: RECORD_SHORTCUT,
                              active: recordShortcut.targetId === order.id,
                           }}
                           onFiscalNumberSet={(value) =>
                              numberFollowingOrders(order.id, value)
                           }
                        />
                     </div>
                  ))}
               </div>
            ) : (
               <Empty>
                  <EmptyHeader>
                     <EmptyMedia variant={'icon'}>
                        <NotebookIcon />
                     </EmptyMedia>
                     <EmptyTitle>No orders found</EmptyTitle>
                     <EmptyDescription>
                        No orders match the search and filters.
                     </EmptyDescription>
                  </EmptyHeader>
               </Empty>
            )}
         </CachedScrollWrapper>
         <Toolbar className="shrink-0 border-t border-border bg-background w-full">
            <ToolbarPaginationPanel
               className="mx-auto gap-2"
               onNext={() => table.nextPage()}
               onPrevious={() => table.previousPage()}
               isNextPageAvailable={table.getCanNextPage()}
               isPreviousPageAvailable={table.getCanPreviousPage()}
               onPage={(index) => table.setPageIndex(index)}
               totalPageCount={table.getPageCount()}
               currentPageIndex={pageIndex}
               onReset={() => table.resetPagination()}
            />
         </Toolbar>
      </div>
   );
}
