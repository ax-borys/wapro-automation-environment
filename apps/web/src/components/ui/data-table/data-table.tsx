'use client';
import type { Row, RowData } from '@tanstack/react-table';
import { flexRender } from '@tanstack/react-table';
import type { Table as TableType } from '@tanstack/react-table';
import type { features } from './data-table-features';
import {
   Table,
   TableBody,
   TableCell,
   TableHead,
   TableHeader,
   TableRow,
} from '../table';
import {
   Empty,
   EmptyDescription,
   EmptyHeader,
   EmptyMedia,
   EmptyTitle,
} from '../empty';
import { Skeleton } from '../skeleton';
import { FileTextIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import React, { Fragment } from 'react';

interface DataTableProps<TData extends RowData> {
   table: TableType<typeof features, TData>;
   /** Why there are no rows, when it isn't the search or the filters. */
   status?: 'loading' | 'failed' | 'loaded';
}

const EMPTY_TEXTS = {
   failed: {
      title: 'Records couldn’t be loaded',
      description: 'Try again in a moment.',
   },
   loaded: {
      title: 'No records found',
      description: 'No records match the search and filters.',
   },
} as const;

export function DataTable<TData extends RowData>({
   table,
   status = 'loaded',
   expandedRender,
}: DataTableProps<TData> & {
   expandedRender?: (row: Row<typeof features, TData>) => ReactNode;
}) {
   if (status === 'loading') {
      return <Skeleton className="m-6 h-24" aria-label="Loading records" />;
   }

   return (
      <div className="overflow-hidden">
         {table.getRowModel()?.rows.length ? (
            <Table>
               <TableHeader>
                  {table.getHeaderGroups().map((headerGroup) => (
                     <TableRow key={headerGroup.id}>
                        {headerGroup.headers.map((header) => {
                           return (
                              <TableHead
                                 key={header.id}
                                 style={{
                                    width: header.getSize(),
                                    minWidth: 0,
                                 }}
                                 className="first:pl-6 last:pr-6"
                              >
                                 {header.isPlaceholder
                                    ? null
                                    : flexRender(
                                         header.column.columnDef.header,
                                         header.getContext(),
                                      )}
                              </TableHead>
                           );
                        })}
                     </TableRow>
                  ))}
               </TableHeader>
               <TableBody>
                  {table.getRowModel().rows.map((row) => (
                     <Fragment key={row.id}>
                        <TableRow
                           data-state={row.getIsSelected() && 'selected'}
                        >
                           {row.getVisibleCells().map((cell) => (
                              <TableCell
                                 key={cell.id}
                                 className="first:pl-6 last:pr-6"
                              >
                                 {flexRender(
                                    cell.column.columnDef.cell,
                                    cell.getContext(),
                                 )}
                              </TableCell>
                           ))}
                        </TableRow>

                        {expandedRender && row.getIsExpanded() ? (
                           <TableRow>
                              <TableCell
                                 className="px-0"
                                 colSpan={row.getVisibleCells().length}
                              >
                                 {expandedRender(row)}
                              </TableCell>
                           </TableRow>
                        ) : null}
                     </Fragment>
                  ))}
               </TableBody>
            </Table>
         ) : (
            <Empty>
               <EmptyHeader>
                  <EmptyMedia variant={'icon'}>
                     <FileTextIcon />
                  </EmptyMedia>
                  <EmptyTitle>{EMPTY_TEXTS[status].title}</EmptyTitle>
                  <EmptyDescription>
                     {EMPTY_TEXTS[status].description}
                  </EmptyDescription>
               </EmptyHeader>
            </Empty>
         )}
      </div>
   );
}
