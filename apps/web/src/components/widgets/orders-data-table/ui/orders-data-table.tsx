'use client';
import { DataTable } from '@/components/ui/data-table';
import { columns } from './columns';
import {
   Toolbar,
   ToolbarDatePickerWithRange,
   ToolbarGroup,
   ToolbarPaginationPanel,
   ToolbarSearchbar,
   ToolbarSelectMenu,
   ToolbarSelectMenuCheckboxItem,
} from '@/components/ui/toolbar';
import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import { useError } from '@/entities/error';
import type { DateRange } from 'react-day-picker';
import { endOfDay, startOfDay } from 'date-fns';
import { useDataTable } from '@/hooks/use-data-table';
import type { OrderModel } from '@/entities/order';
import {
   fetchFinishedOrders,
   useLoadOrders,
   useOrdersStore,
} from '@/entities/order';
import { OrderDetails } from '@/components/widgets/order';

/** Orders recorded or cancelled within the chosen days. */
export function OrdersDataTable() {
   const [date, setDate] = useState<DateRange | undefined>(() => ({
      from: new Date(),
      to: new Date(),
   }));
   const [orderIds, setOrderIds] = useState<Array<OrderModel['id']>>([]);
   const orders = useOrdersStore((s) => s.orders);
   const loadOrders = useLoadOrders();
   const { raiseError } = useError();

   const load = useEffectEvent(async () => {
      try {
         return await loadOrders(() =>
            fetchFinishedOrders({
               from: date?.from && startOfDay(date.from),
               // Until a second day is picked, the range is one day.
               to: date?.from && endOfDay(date.to ?? date.from),
            }),
         );
      } catch (error) {
         raiseError(error);
         return [];
      }
   });

   useEffect(() => {
      let isCurrent = true;

      void load().then((ids) => {
         // Another range was picked in the meantime.
         if (isCurrent) {
            setOrderIds(ids);
         }
      });

      return () => {
         isCurrent = false;
      };
   }, [date]);

   const data = useMemo(
      () => orderIds.map((id) => orders[id]),
      [orderIds, orders],
   );

   const { globalFilter, table, setGlobalFilter } = useDataTable(
      data,
      columns,
      {
         pagination: { pageSize: 20 },
         autoResetPageIndex: false,
         initialSortingState: [{ id: 'finished', desc: true }],
      },
   );

   return (
      <div className="flex flex-col h-full max-h-full shrink min-h-0">
         <Toolbar>
            <ToolbarGroup>
               <ToolbarDatePickerWithRange date={date} onDateSelect={setDate} />
            </ToolbarGroup>
            <ToolbarGroup className="mx-auto">
               <ToolbarSearchbar
                  value={globalFilter}
                  onSearch={(value) => setGlobalFilter(value)}
               />
            </ToolbarGroup>
            <ToolbarGroup>
               <ToolbarSelectMenu name="Select columns">
                  {table
                     .getAllColumns()
                     .filter((column) => column.getCanHide())
                     .map((column) => (
                        <ToolbarSelectMenuCheckboxItem
                           key={column.id}
                           className="capitalize"
                           checked={column.getIsVisible()}
                           onCheckedChange={(value) =>
                              column.toggleVisibility(!!value)
                           }
                        >
                           {column.id}
                        </ToolbarSelectMenuCheckboxItem>
                     ))}
               </ToolbarSelectMenu>
            </ToolbarGroup>
         </Toolbar>
         <div className="flex flex-col h-full max-h-full shrink min-h-0">
            <div className="max-h-full min-h-0  overflow-auto shrink">
               <DataTable
                  table={table}
                  expandedRender={(row) => (
                     <div className="flex flex-col gap-4 px-6 py-4 whitespace-normal">
                        <OrderDetails order={row.original.original} />
                     </div>
                  )}
               />
            </div>
            <div className="flex-1 shrink"></div>
            <Toolbar className="shrink-0 border-t border-border bg-background w-full">
               <ToolbarPaginationPanel
                  className="mx-auto gap-2"
                  onNext={() => table.nextPage()}
                  onPrevious={() => table.previousPage()}
                  isNextPageAvailable={table.getCanNextPage()}
                  isPreviousPageAvailable={table.getCanPreviousPage()}
                  onPage={(index) => table.setPageIndex(index)}
                  totalPageCount={table.getPageCount()}
                  currentPageIndex={table.state.pagination.pageIndex}
                  onReset={() => table.resetPagination()}
               />
            </Toolbar>
         </div>
      </div>
   );
}
