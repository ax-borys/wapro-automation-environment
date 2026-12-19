'use client';
import { DataTable } from '@/components/ui/data-table';
import type { OfferData } from './columns';
import { columns } from './columns';
import { useMemo, useState } from 'react';
import { useOffersStore } from '@/entities/offer';
import {
   Toolbar,
   ToolbarGroup,
   ToolbarPaginationPanel,
   ToolbarSearchbar,
   ToolbarSelectMenu,
   ToolbarSelectMenuCheckboxItem,
} from '@/components/ui/toolbar';
import { useDataTable } from '@/hooks/use-data-table';
import { useGetAndStoreOffers } from '@/entities/offer/hooks/use-get-and-store-offers';

export function OffersDataTable({
   initialData,
}: {
   initialData: Array<OfferData>;
}) {
   const { offers } = useOffersStore();

   const [initialized, setInitialized] = useState<boolean>(false);

   useGetAndStoreOffers(() => setInitialized(true));

   const dataInput = useMemo(() => Object.values(offers), [offers]);

   const { globalFilter, table, setGlobalFilter } = useDataTable(
      initialized ? dataInput : initialData,
      columns,
   );

   return (
      <div className="flex flex-col h-full max-h-full shrink min-h-0">
         <Toolbar>
            <ToolbarGroup></ToolbarGroup>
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
               <DataTable table={table} />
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
