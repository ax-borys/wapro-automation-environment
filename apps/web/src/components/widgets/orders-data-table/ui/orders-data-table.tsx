'use client';
import { DataTable } from '@/components/ui/data-table';
import type { OrderData } from './columns';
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
import {
   useCallback,
   useEffect,
   useEffectEvent,
   useMemo,
   useState,
} from 'react';
import { useError } from '@/entities/error';
import type { DateRange } from 'react-day-picker';
import { endOfDay, formatISO, startOfDay } from 'date-fns';
import { useDataTable } from '@/hooks/use-data-table';
import { useFetchFulfilledOrders, useOrdersStore } from '@/entities/order';
import { Order } from './order';

export function OrdersDataTable({
   initialData,
}: {
   initialData: Array<OrderData>;
}) {
   const [date, setDate] = useState<DateRange | undefined>(() => ({
      from: new Date(),
      to: new Date(),
   }));

   const fromTime = date?.from ? startOfDay(date.from).getTime() : 0;
   const toTime = date?.to ? endOfDay(date.to).getTime() : Infinity;

   const satisfiesDateRange = useCallback(
      (time: Date): boolean => {
         const t = time.getTime();

         return t >= fromTime && t <= toTime;
      },
      [fromTime, toTime],
   );

   const orders = useOrdersStore((s) => s.orders);

   const orderList = useMemo(
      () =>
         Object.values(orders).filter(
            (order) =>
               satisfiesDateRange(order.original.createdAt) &&
               order.original.status === 'FULFILLED',
         ),
      [orders, satisfiesDateRange],
   );

   const data = orderList;

   const addOrders = useOrdersStore((s) => s.addMany);
   const { raiseError } = useError();

   const fetchFulfilledOrders = useFetchFulfilledOrders(orders);

   // Reads the latest fetch and store functions without refetching when they change.
   const loadOrders = useEffectEvent((range: DateRange | undefined) => {
      const result = fetchFulfilledOrders({
         dateRange: {
            from: range?.from ? formatISO(startOfDay(range.from)) : null,
            to: range?.to ? formatISO(endOfDay(range.to)) : null,
         },
      });

      result.then(addOrders, raiseError);
   });

   useEffect(() => {
      loadOrders(date);
   }, [date]);

   const { globalFilter, table, setGlobalFilter } = useDataTable(
      data,
      columns,
      {
         pagination: { pageSize: 20 },
         autoResetPageIndex: false,
         initialSortingState: [{ id: 'preparedAt', desc: false }],
         columnVisibility: { preparedAt: false },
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
                  expandedRender={(row) => <Order id={row.original.id} />}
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
