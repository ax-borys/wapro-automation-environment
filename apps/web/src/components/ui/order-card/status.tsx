import type { FullOrder } from '@wae/contract';
import type React from 'react';
import type { OrderModel, OrderStage } from '@/entities/order';
import { getOrderStage } from '@/entities/order';
import { cn } from '@/lib/utils';
import { Badge } from '../badge';

const stageMeta: Record<
   OrderStage,
   {
      label: string;
      hint: (documentType: FullOrder['requiredDocumentType']) => string;
      dot: string;
      chip: string;
   }
> = {
   outdated: {
      label: 'Outdated',
      hint: () => 'The channel changed this order, but the change could not be saved.',
      dot: 'bg-red-500',
      chip: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300',
   },
   empty: {
      label: 'Nothing to record',
      hint: () => 'The channel removed every item. Restore an item or cancel the order.',
      dot: 'bg-muted-foreground',
      chip: 'bg-muted text-muted-foreground',
   },
   'on-hold': {
      label: 'On hold',
      hint: () => 'Shipping is suspended. Change its status to record the order.',
      dot: 'bg-amber-500',
      chip: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
   },
   unlinked: {
      label: 'Not linked',
      hint: (type) =>
         type === 'INVOICE'
            ? 'Link every offer and delivery to WAPRO products first.'
            : 'Link every offer and delivery to WAPRO products, or use a receipt from WAPRO.',
      dot: 'bg-red-500',
      chip: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300',
   },
   'needs-number': {
      label: 'Needs number',
      hint: (type) =>
         type === 'INVOICE'
            ? 'Enter the invoice number issued in WAPRO.'
            : 'Enter the fiscal number, and the receipt number if you made it in WAPRO.',
      dot: 'bg-amber-500',
      chip: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
   },
   ready: {
      label: 'Ready to record',
      hint: () => 'Everything is in place. Record it in WAPRO.',
      dot: 'bg-blue-500',
      chip: 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
   },
   recording: {
      label: 'Recording…',
      hint: () => 'Saving the document in WAPRO.',
      dot: 'bg-blue-500 animate-pulse',
      chip: 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
   },
   recorded: {
      label: 'Recorded',
      hint: () => 'Document saved in WAPRO.',
      dot: 'bg-green-500',
      chip: 'bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300',
   },
   cancelled: {
      label: 'Cancelled',
      hint: () => 'Nothing to record.',
      dot: 'bg-muted-foreground',
      chip: 'bg-muted text-muted-foreground',
   },
   'refund-needed': {
      label: 'Refund needed',
      hint: () => 'Items were cancelled after recording. Confirm the refund.',
      dot: 'bg-red-500',
      chip: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300',
   },
   'partially-refunded': {
      label: 'Partly refunded',
      hint: () => 'Some of the money was given back.',
      dot: 'bg-amber-500',
      chip: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
   },
   refunded: {
      label: 'Refunded',
      hint: () => 'All of the money was given back.',
      dot: 'bg-muted-foreground',
      chip: 'bg-muted text-muted-foreground',
   },
};

export function OrderCardStageBadge({
   stage,
   ...props
}: React.ComponentProps<typeof Badge> & { stage: OrderStage }) {
   const { chip, dot, label } = stageMeta[stage];

   return (
      <Badge className={cn('h-6 gap-1.5 px-2.5', chip)} {...props}>
         <span className={cn('size-1.5 rounded-full', dot)} />
         {label}
      </Badge>
   );
}

/** Where the order is, and what it needs next. */
export function OrderCardStatus({ order }: { order: OrderModel }) {
   const stage = getOrderStage(order);

   return (
      <div className="flex flex-col gap-1.5">
         <OrderCardStageBadge stage={stage} role="status" />
         <p className="text-xs text-muted-foreground">
            {stageMeta[stage].hint(order.original.requiredDocumentType)}
         </p>
      </div>
   );
}
