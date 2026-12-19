import { features } from '@/components/ui/data-table';
import type { DataTableFeatures } from '@/components/ui/data-table/data-table-features';
import type {
   ColumnDef,
   ColumnVisibilityState,
   PaginationState,
   RowData,
   SortingState,
} from '@tanstack/react-table';
import { useTable } from '@tanstack/react-table';
import { useState, useSyncExternalStore } from 'react';
import type { DateRange } from 'react-day-picker';

export function useDataTable<TData extends RowData>(
   data: Array<TData>,
   columns: Array<ColumnDef<DataTableFeatures, TData>>,
   options?: {
      initialSortingState?: SortingState;
      autoResetPageIndex?: boolean;
      pagination?: {
         pageIndex?: number;
         pageSize?: number;
      };
      columnVisibility?: ColumnVisibilityState;
      resetPaginationDeps?: Array<unknown>;
   },
) {
   const [date, setDate] = useState<DateRange | undefined>();

   const [columnVisibility, setColumnVisibility] =
      useState<ColumnVisibilityState>(options?.columnVisibility ?? {});

   const [globalFilter, setGlobalFilter] = useState('');

   // False during server rendering and hydration (fixes a hydration error with
   // pageIndex=0), true once running in the browser.
   const isMounted = useSyncExternalStore(
      subscribeToNothing,
      () => true,
      () => false,
   );

   const [sorting, setSorting] = useState<SortingState>(
      options?.initialSortingState
         ? options.initialSortingState
         : [{ id: 'title', desc: false }],
   );

   const [pagination, setPagination] = useState<PaginationState>({
      pageIndex: options?.pagination?.pageIndex ?? 0,
      pageSize: options?.pagination?.pageSize ?? 10,
   });

   // Back to the first page whenever the filter, the dates or the caller's deps change.
   const resetDeps = [
      globalFilter,
      date,
      ...(options?.resetPaginationDeps ?? []),
   ];
   const [prevResetDeps, setPrevResetDeps] = useState(resetDeps);

   if (!sameValues(resetDeps, prevResetDeps)) {
      setPrevResetDeps(resetDeps);
      setPagination((s) => ({ ...s, pageIndex: 0 }));
   }

   const table = useTable<DataTableFeatures, TData>({
      columns,
      data,
      features,
      onColumnVisibilityChange: setColumnVisibility,
      onPaginationChange: setPagination,
      onSortingChange: setSorting,
      autoResetPageIndex: options?.autoResetPageIndex ?? false,
      globalFilterFn: 'fuzzy',
      state: {
         columnVisibility,
         globalFilter,
         sorting,
         pagination,
      },
      initialState: {
         pagination,
      },
      getRowCanExpand: () => true,
   });

   return {
      table,
      date,
      setDate,
      columnVisibility,
      globalFilter,
      isMounted,
      setGlobalFilter,
      setSorting,
   };
}

const subscribeToNothing = () => () => {};

const sameValues = (a: Array<unknown>, b: Array<unknown>) =>
   a.length === b.length && a.every((value, i) => Object.is(value, b[i]));
