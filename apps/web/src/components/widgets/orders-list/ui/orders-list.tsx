'use client';

import type { OrderModel } from '@/entities/order';
import {
   followingFiscalNumbers,
   useOrdersStore,
   useWorkListStore,
} from '@/entities/order';
import { useEffect, useMemo, useRef } from 'react';
import { CachedScrollWrapper } from '@/components/ui/cached-scroll-wrapper';
import { Toolbar, ToolbarPaginationPanel } from '@/components/ui/toolbar';
import { useDataTable } from '@/hooks/use-data-table';
import { useOrdersListStore } from '../model/store';
import { usePullOrders } from '../model/use-pull-orders';
import { useRecordAndFollow } from '../model/use-record-and-follow';
import {
   RECORD_SHORTCUT,
   useRecordShortcut,
} from '../model/use-record-shortcut';
import { columns } from './columns';
import { FailedChannels } from './failed-channels';
import { NoOrders } from './no-orders';
import { OrdersToolbar } from './orders-toolbar';
import { PendingOrder } from './pending-order';

const NO_IDS: Array<OrderModel['id']> = [];

/** The orders to work through: pending ones, and what was finished today. */
export function OrdersList() {
   const orders = useOrdersStore((s) => s.orders);
   const setDraft = useOrdersStore((s) => s.setDraft);
   const orderIds = useWorkListStore((s) => s.workList?.orderIds ?? null);
   const documentType = useOrdersListStore((s) => s.documentType);

   const { pull, isPulling, failedChannels } = usePullOrders();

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

   const emptyReason = () => {
      if (orderIds === null) {
         return isPulling ? 'loading' : 'failed';
      }

      return allOrders.length ? 'not-found' : 'done';
   };

   return (
      <div className="flex-1 min-h-0 flex flex-col">
         <OrdersToolbar
            orders={allOrders}
            ordersOfCurrentPage={ordersOfCurrentPage}
            search={globalFilter}
            onSearch={setGlobalFilter}
            isPulling={isPulling}
            onPull={pull}
         />
         <FailedChannels channels={failedChannels} />
         <CachedScrollWrapper
            ref={scrollerRef}
            cacheKey={listKey}
            className="overflow-y-scroll min-h-0 flex-1"
         >
            {ordersOfCurrentPage.length ? (
               <div className="flex flex-col gap-4 p-0">
                  {ordersOfCurrentPage.map((order) => (
                     <div
                        key={order.id}
                        {...recordShortcut.getOrderProps(order.id)}
                     >
                        <PendingOrder
                           id={order.id}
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
               <NoOrders reason={emptyReason()} />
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
