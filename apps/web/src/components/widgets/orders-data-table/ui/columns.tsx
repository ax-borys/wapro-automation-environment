'use client';
import { UpdateFiscalNumber } from '@/components/features/update-fiscal-number';
import { InvoiceNumberBadge, ReceiptNumberBadge } from '@/components/ui/badges';
import { Button } from '@/components/ui/button';
import type { DataTableFeatures } from '@/components/ui/data-table/data-table-features';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuGroup,
   DropdownMenuItem,
   DropdownMenuLabel,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
   BadgeFiskalNumber,
   BadgePaid,
   BadgePickup,
} from '@/components/ui/receipt-card';
import type { OrderModel } from '@/entities/order';
import { formatFullname } from '@/entities/order';
import {
   ArrowSquareOutIcon,
   CaretDownIcon,
   CaretRightIcon,
   CashRegisterIcon,
   PenIcon,
} from '@phosphor-icons/react';
import { createColumnHelper } from '@tanstack/react-table';
import type { Order } from '@wae/contract';
import currency from 'currency.js';
import { EllipsisVerticalIcon } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import type { ComponentProps } from 'react';

export type OrderData = OrderModel;

const columnHelper = createColumnHelper<DataTableFeatures, OrderData>();

export const columns = columnHelper.columns([
   columnHelper.display({
      id: 'expand',
      cell: ({ row: r }) => {
         const isExpanded = r.getIsExpanded();

         return (
            <Button variant={'ghost'} onClick={r.getToggleExpandedHandler()}>
               {isExpanded ? <CaretDownIcon /> : <CaretRightIcon />}
            </Button>
         );
      },
      size: 36,
      minSize: 36,
      maxSize: 36,
   }),
   columnHelper.accessor('original.preparedAt', {
      id: 'preparedAt',
      enableHiding: true,
      sortFn: 'datetime',
   }),
   columnHelper.accessor(
      (r) =>
         formatFullname(
            r?.original.recipient.firstName,
            r?.original.recipient.lastName,
            r?.original.recipient.companyName,
         ),
      {
         id: 'recipient full name',
         header: () => <div className="w-30">Recipient</div>,
         cell: ({ row: r }) => {
            const value = r.getValue<string>('recipient full name');

            return <div className="w-50 max-w-50 overflow-x-auto">{value}</div>;
         },
         size: 200,
      },
   ),
   columnHelper.accessor('original.customer.externalId', {
      header: () => <div className="text-left">Buyer</div>,
      cell: ({ row: r }) => {
         const value = r.getValue<string>('original_customer_externalId');

         return <div className="text-left">{value}</div>;
      },
      size: 600,
   }),
   columnHelper.accessor('original.packages', {
      header: () => <div className="text-center">Packages</div>,
      cell: ({ row: r }) => {
         const value = r.getValue<number>('original_packages');

         return <div className="text-center">{value}</div>;
      },
      size: 100,
   }),
   columnHelper.accessor(
      (r) => r.receipt.original?.number ?? r.invoice.original?.number ?? '---',
      {
         header: () => <div className="text-center">Number</div>,
         id: 'number',
         cell: ({ row: r }) => {
            const receiptNumber = r.original.receipt.original?.number;
            const invoiceNumber = r.original.invoice.original?.number;

            return (
               <div className="text-center">
                  {receiptNumber ? (
                     <ReceiptNumberBadge value={receiptNumber} />
                  ) : (
                     <InvoiceNumberBadge value={invoiceNumber ?? 'N/D'} />
                  )}
               </div>
            );
         },
         size: 150,
      },
   ),
   columnHelper.accessor('receipt.original.fiscalNumber', {
      header: () => <div className="text-center">Fiscal number</div>,
      cell: ({ row: r }) => {
         const fiscalNumber = r.getValue<string | undefined>(
            'receipt_original_fiscalNumber',
         );

         return (
            <div className="text-center">
               {fiscalNumber ? (
                  <BadgeFiskalNumber value={fiscalNumber} />
               ) : (
                  '---'
               )}
            </div>
         );
      },
      size: 150,
   }),
   columnHelper.accessor('original.paymentMethod', {
      header: () => <div className="text-center">Payment method</div>,
      cell: ({ row: r }) => {
         const value = r.getValue<Order['paymentMethod']>(
            'original_paymentMethod',
         );

         return (
            <div className="text-center">
               {value === 'PREPAID' ? <BadgePaid /> : <BadgePickup />}
            </div>
         );
      },
      size: 150,
   }),
   columnHelper.accessor(
      (r) =>
         currency(r.original.totalToPay, {
            decimal: ',',
            symbol: 'zł',
            pattern: '# !',
            separator: ' ',
            fromCents: true,
         }).format(),
      {
         header: () => <div className="text-right">Total</div>,
         id: 'totalToPay',
         cell: ({ row: r }) => {
            const total = r.getValue<string>('totalToPay');

            return <div className="text-right font-medium">{total}</div>;
         },
         size: 600,
      },
   ),
   columnHelper.display({
      id: 'link',
      cell: ({ row: r }) => {
         const value = r.original.original.externalId;

         return (
            <div className="flex flex-col w-fit">
               <Button
                  variant={'ghost'}
                  className="text-blue-700 dark:text-blue-300"
                  asChild
               >
                  <Link
                     className="underline flex items-center justify-center gap-1"
                     href={
                        'https://salescenter.allegro.com/orders?query=' + value
                     }
                     target="_blank"
                     rel="noopener noreferrer"
                  >
                     <ArrowSquareOutIcon />
                  </Link>
               </Button>
            </div>
         );
      },
      size: 36,
      minSize: 36,
      maxSize: 36,
   }),
   columnHelper.display({
      id: 'actions',
      cell: ({ row: r }) => (
         <OrderActions
            orderId={r.original.id}
            hasReceipt={!!r.original.receipt.original}
         />
      ),
      size: 40,
      minSize: 40,
   }),
]);

/** Row actions: edit the receipt's fiscal number. A component so it can hold state. */
function OrderActions({
   orderId,
   hasReceipt,
}: {
   orderId: ComponentProps<typeof UpdateFiscalNumber>['orderId'];
   hasReceipt: boolean;
}) {
   const [selected, setSelected] = useState<'FISCAL_NUMBER' | null>(null);

   return (
      <div className="flex flex-col w-full">
         <DropdownMenu>
            <DropdownMenuTrigger asChild>
               <Button variant={'ghost'}>
                  <EllipsisVerticalIcon />
               </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent onChange={() => {}} className="min-w-40">
               <DropdownMenuGroup>
                  <DropdownMenuLabel className="flex items-center gap-1">
                     <PenIcon />
                     Edit
                  </DropdownMenuLabel>
                  {hasReceipt ? (
                     <DropdownMenuItem
                        onSelect={() => setSelected('FISCAL_NUMBER')}
                     >
                        <CashRegisterIcon /> Fiscal number
                     </DropdownMenuItem>
                  ) : null}
               </DropdownMenuGroup>
            </DropdownMenuContent>
         </DropdownMenu>
         {selected === 'FISCAL_NUMBER' && hasReceipt ? (
            <UpdateFiscalNumber
               orderId={orderId}
               defaultOpen={true}
               onClosed={() => setSelected(null)}
            />
         ) : null}
      </div>
   );
}
