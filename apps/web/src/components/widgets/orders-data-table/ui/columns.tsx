'use client';

import {
   ArrowSquareOutIcon,
   CaretDownIcon,
   CaretRightIcon,
} from '@phosphor-icons/react';
import { createColumnHelper } from '@tanstack/react-table';
import { formatGrosze } from '@wae/lib';
import { format } from 'date-fns';
import { OrderActions } from '@/components/features/order-actions';
import { Button } from '@/components/ui/button';
import { CopyValue } from '@/components/ui/copy-value';
import type { DataTableFeatures } from '@/components/ui/data-table/data-table-features';
import { OrderCardStageBadge, shippingLabel } from '@/components/ui/order-card';
import type { OrderModel } from '@/entities/order';
import { formatFullname, getOrderStage, orderUrl } from '@/entities/order';

const columnHelper = createColumnHelper<DataTableFeatures, OrderModel>();

const refundedOf = ({ original }: OrderModel) =>
   original.refunds.reduce((sum, r) => sum + r.amount, 0);

export const columns = columnHelper.columns([
   columnHelper.display({
      id: 'expand',
      enableHiding: false,
      cell: ({ row }) => {
         const isExpanded = row.getIsExpanded();

         return (
            <Button
               variant="ghost"
               size="icon"
               aria-label="Order details"
               aria-expanded={isExpanded}
               onClick={row.getToggleExpandedHandler()}
            >
               {isExpanded ? <CaretDownIcon /> : <CaretRightIcon />}
            </Button>
         );
      },
      size: 36,
   }),
   columnHelper.accessor(
      ({ original }) => original.recordedAt ?? original.cancelledAt,
      {
         id: 'finished',
         header: 'Finished',
         sortFn: 'datetime',
         cell: ({ row: { original: order } }) => {
            const date = order.original.recordedAt ?? order.original.cancelledAt;

            return date ? format(date, 'd MMM, HH:mm') : null;
         },
         size: 110,
      },
   ),
   columnHelper.accessor(
      ({ original }) =>
         formatFullname(original.fulfillment?.recipient ?? original.buyer),
      {
         id: 'recipient',
         header: 'Recipient',
         cell: ({ getValue }) => (
            <div className="max-w-56 truncate" title={getValue()}>
               {getValue()}
            </div>
         ),
         size: 220,
      },
   ),
   columnHelper.accessor((order) => getOrderStage(order), {
      id: 'status',
      header: 'Status',
      cell: ({ getValue }) => <OrderCardStageBadge stage={getValue()} />,
      size: 140,
   }),
   columnHelper.accessor(
      ({ original: { fulfillment } }) =>
         fulfillment ? shippingLabel(fulfillment.status) : '',
      { id: 'shipping', header: 'Shipping', size: 130 },
   ),
   columnHelper.accessor(
      ({ original }) => original.receipt?.number ?? original.invoice?.number,
      {
         id: 'number',
         header: 'Document',
         cell: ({ row: { original: order } }) => {
            const { receipt, invoice } = order.original;
            const number = receipt?.number ?? invoice?.number;

            return number ? (
               <CopyValue
                  label={receipt ? 'Receipt' : 'Invoice'}
                  value={number}
               />
            ) : (
               '—'
            );
         },
         size: 200,
      },
   ),
   columnHelper.accessor(({ original }) => original.receipt?.fiscalNumber, {
      id: 'fiscal number',
      header: 'Fiscal number',
      cell: ({ getValue }) => {
         const value = getValue();

         return value ? <CopyValue label="No." value={value} /> : '—';
      },
      size: 140,
   }),
   columnHelper.accessor(({ original }) => original.total, {
      id: 'total',
      header: () => <div className="text-right">Total</div>,
      cell: ({ row: { original: order } }) => {
         const refunded = refundedOf(order);

         return (
            <div className="text-right font-medium tabular-nums">
               {formatGrosze(order.original.total)}
               {refunded ? (
                  <div className="text-xs font-normal text-muted-foreground">
                     {formatGrosze(refunded)} refunded
                  </div>
               ) : null}
            </div>
         );
      },
      size: 130,
   }),
   // Hidden from view, but what staff most often search by.
   columnHelper.accessor(({ original }) => original.externalId, {
      id: 'order',
      header: () => null,
      enableHiding: false,
      cell: ({ row: { original: order } }) => {
         const { channel, externalId } = order.original;
         const href = orderUrl(channel.type, externalId);

         return href ? (
            <Button variant="ghost" size="icon" asChild>
               <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open the order on the channel"
                  title={externalId}
               >
                  <ArrowSquareOutIcon />
               </a>
            </Button>
         ) : null;
      },
      size: 36,
   }),
   columnHelper.display({
      id: 'actions',
      enableHiding: false,
      cell: ({ row }) => <OrderActions orderId={row.original.id} />,
      size: 40,
   }),
]);
