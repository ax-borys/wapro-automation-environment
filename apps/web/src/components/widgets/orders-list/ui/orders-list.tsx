'use client';

import { Separator } from '@/components/ui/separator';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import {
   ArrowsClockwiseIcon,
   NotebookIcon,
   ReceiptIcon,
   SmileyIcon,
} from '@phosphor-icons/react';
import type { OrderModel } from '@/entities/order';
import { useFetchPendingOrders, useOrdersStore } from '@/entities/order';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { useError } from '@/entities/error';
import { Order } from './order';
import { sortOrders } from '../utils/sort-orders';
import { CachedScrollWrapper } from '@/components/ui/cached-scroll-wrapper';
import { useOrdersListStore } from '../model/store';
import { useOrdersFilter } from '../model/use-orders-filter';
import { useRecordAndFollow } from '../model/use-record-and-follow';
import {
   RECORD_SHORTCUT,
   useRecordShortcut,
} from '../model/use-record-shortcut';
import { useFulfillOrders } from '@/entities/order';
import { RequiredDocumentTypeFilter } from './required-document-type-filter';
import { getOrderStage } from '@/entities/order';
import { useOffersStore } from '@/entities/offer';
import { useGetAndStoreOffers } from '@/entities/offer/hooks/use-get-and-store-offers';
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

export function OrdersList() {
   const {
      orders,
      addMany,
      selectMany,
      unselectMany,
      getStatus,
      setDraftFiscalNumber,
   } = useOrdersStore();

   const { raiseError } = useError();

   const sortedOrderIds = useOrdersListStore((s) => s.sortedOrderIds);
   const setSortedOrderIds = useOrdersListStore((s) => s.setSortedOrderIds);
   const sortedOrdersList = [...sortedOrderIds].map((id) => orders[id]);

   // Toolbar numbers cover the whole list, whatever the filter, search or page.
   const documentTypeCounts = {
      ALL: sortedOrdersList.length,
      RECEIPT: sortedOrdersList.filter(
         (order) => order.requiredDocumentType === 'RECEIPT',
      ).length,
      INVOICE: sortedOrdersList.filter(
         (order) => order.requiredDocumentType === 'INVOICE',
      ).length,
   };
   // Cancelled orders never get a document, so they don't count as left to do.
   const activeOrders = sortedOrdersList.filter(
      (order) => order.original.status !== 'CANCELLED',
   );
   const recordedCount = activeOrders.filter(
      (order) => getStatus(order.id) === 'RECORDED',
   ).length;

   const currentFilters = useOrdersListStore((s) => s.filters);
   const filter = useOrdersFilter();

   // Same array while orders, their order and the filters are unchanged, so the
   // table keeps its state between renders.
   const filtredOrders = useMemo(
      () => filter([...sortedOrderIds].map((id) => orders[id])),
      [filter, sortedOrderIds, orders],
   );
   const filtredOrdersIds = filtredOrders.map((order) => order.id);
   const ordersList = filtredOrders;

   const { table, globalFilter, setGlobalFilter } = useDataTable(
      ordersList,
      columns,
      {
         autoResetPageIndex: false,
         pagination: { pageSize: 20 },
         resetPaginationDeps: [currentFilters],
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

   const fulfillOrders = useFulfillOrders();
   const offers = useOffersStore((s) => s.offers);

   const fetchPendingOrders = useFetchPendingOrders();

   const { isLoaded: areOffersLoaded } = useGetAndStoreOffers();

   const isEmpty = !sortedOrdersList.length;
   const [fetched, setFetched] = useState(!isEmpty);
   const isFetching = !fetched;

   // The first load starts by itself, so it counts as pulling from the start.
   const [isPulling, setIsPulling] = useState(isFetching);

   const pullPendingOrders = () => {
      fetchPendingOrders()
         .then((pendingOrders) => {
            addMany(pendingOrders);
            setSortedOrderIds(
               new Set(pendingOrders.sort(sortOrders).map((order) => order.id)),
            );
            setFetched(true);
            // On failure the error dialog explains; what the list showed stays.
         }, raiseError)
         .finally(() => setIsPulling(false));
   };

   // Reads the latest fetch and store functions without refetching when they change.
   const loadPendingOrders = useEffectEvent(() => {
      pullPendingOrders();
   });

   useEffect(() => {
      // Load orders only after offers have loaded
      if (!areOffersLoaded) {
         return;
      }

      // Later pulls happen only when the user asks for them
      if (!isFetching) {
         return;
      }

      loadPendingOrders();
   }, [isFetching, areOffersLoaded]);

   const refreshOrders = () => {
      setIsPulling(true);
      pullPendingOrders();
   };

   const generateBulkFiscalNumber = (
      orderId: OrderModel['id'],
      value: string,
   ) => {
      const filtredOrders = ordersList.filter(
         (order) => order.requiredDocumentType === 'RECEIPT',
      );

      const currentReceiptIndex = filtredOrders
         .map((order) => order.id)
         .indexOf(orderId);

      if (currentReceiptIndex === -1) {
         return;
      }

      const restOrders = filtredOrders.slice(currentReceiptIndex + 1);

      restOrders.forEach((order, i) => {
         const status = getStatus(order.id);

         if (status !== 'RECORD') {
            return;
         }

         const newValue = Number(value) + i + 1;

         setDraftFiscalNumber(order.id, newValue);
      });
   };

   const ordersOfCurrentPage = table
      .getRowModel()
      .rows.flatMap((row) =>
         row.getVisibleCells().map((cell) => orders[cell.row.original.id]),
      );

   // Each filter and page keeps its own scroll position.
   const listKey = `pending-orders-${currentFilters.requiredDocumentType}-${pageIndex}`;
   const scrollerRef = useRef<HTMLDivElement>(null);

   const recordAndFollow = useRecordAndFollow({
      scrollerRef,
      orders: ordersOfCurrentPage,
      listKey,
   });
   const recordShortcut = useRecordShortcut({
      scrollerRef,
      orders: isFetching ? [] : ordersOfCurrentPage,
      onRecord: recordAndFollow,
   });

   const idsOfCurrentPage = [
      ...new Set(ordersOfCurrentPage.map((order) => order.id)),
   ];
   const selectedOrders = ordersOfCurrentPage.filter(
      (order) => order.isSelected,
   );
   const selectedOrdersIds = selectedOrders.map((order) => order.id);
   const isSelectedAll = selectedOrders.length === ordersOfCurrentPage.length;

   const selectAllHandler = () => {
      if (isSelectedAll) {
         unselectMany(selectedOrdersIds);
      } else {
         selectMany(idsOfCurrentPage);
      }
   };

   const readySelectedIds = selectedOrders
      .filter((order) => getOrderStage(order, offers) === 'ready')
      .map((order) => order.id);

   return (
      <div className="flex-1 min-h-0 flex flex-col">
         <Toolbar className="gap-4">
            {/* Equal sides centre the search when there is room for it. */}
            <ToolbarGroup className="flex-1">
               <div
                  className="flex items-center gap-3 cursor-pointer"
                  onClick={selectAllHandler}
               >
                  <Checkbox
                     checked={isSelectedAll}
                     className="cursor-pointer"
                  />
                  <span className="select-none text-muted-foreground text-sm whitespace-nowrap">
                     Select all{' '}
                     {filtredOrdersIds.length && !selectedOrders.length
                        ? `(${filtredOrdersIds.length})`
                        : null}
                  </span>
               </div>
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
                        onClick={() => fulfillOrders(readySelectedIds)}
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
               <RequiredDocumentTypeFilter counts={documentTypeCounts} />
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
                        disabled={isPulling || !areOffersLoaded}
                        onClick={refreshOrders}
                     >
                        <ArrowsClockwiseIcon
                           className={cn(isPulling && 'animate-spin')}
                        />
                     </Button>
                  </TooltipTrigger>
                  <TooltipContent>Refresh orders</TooltipContent>
               </Tooltip>
               <GroupOrdersActions orderIds={selectedOrdersIds} />
            </ToolbarGroup>
         </Toolbar>
         <CachedScrollWrapper
            ref={scrollerRef}
            cacheKey={listKey}
            className="overflow-y-scroll min-h-0 flex-1"
         >
            {isFetching ? (
               <Empty className="w-full">
                  <EmptyHeader>
                     <EmptyMedia variant="icon">
                        <Spinner />
                     </EmptyMedia>
                     <EmptyTitle className="shimmer">
                        Loading orders...
                     </EmptyTitle>
                     <EmptyDescription>
                        Please wait while orders are being fetched from
                        connected providers. Do not refresh the page.
                     </EmptyDescription>
                  </EmptyHeader>
               </Empty>
            ) : fetched && isEmpty ? (
               <Empty className="w-full">
                  <EmptyHeader>
                     <EmptyMedia variant="icon">
                        <SmileyIcon />
                     </EmptyMedia>
                     <EmptyTitle>Orders are completed. Congrats! 🎉</EmptyTitle>
                     <EmptyDescription>
                        All pending orders were processed and fulfilled. Use the
                        refresh button above to check for new ones.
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
                           onRecord={() => recordAndFollow(order.id)}
                           recordShortcut={{
                              key: RECORD_SHORTCUT,
                              active: recordShortcut.targetId === order.id,
                           }}
                           onChangeFiscalNumber={(value) => {
                              if (!value) {
                                 return;
                              }

                              generateBulkFiscalNumber(order.id, String(value));
                           }}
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
                        Unfortunatly, no orders matched filters.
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
