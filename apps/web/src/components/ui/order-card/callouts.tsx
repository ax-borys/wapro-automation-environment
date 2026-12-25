import { InfoIcon, WarningIcon } from '@phosphor-icons/react';
import {
   isCancelledAfterShipping,
   isCancelledAndRefunded,
   isRecorded,
   isRefundNeeded,
   isTracked,
} from '@wae/kernel';
import { format } from 'date-fns';
import type React from 'react';
import type { OrderModel } from '@/entities/order';
import { cn } from '@/lib/utils';
import {
   Item,
   ItemActions,
   ItemContent,
   ItemDescription,
   ItemMedia,
   ItemTitle,
} from '../item';

const calloutTones = {
   danger: {
      Icon: WarningIcon,
      className:
         'border-destructive/40 bg-destructive/5 [&_[data-slot=item-media]]:text-destructive',
   },
   info: {
      Icon: InfoIcon,
      className: 'border-border bg-muted/50',
   },
} as const;

/** Something staff should know or decide about the order. */
function Callout({
   tone,
   title,
   children,
   action,
}: {
   tone: keyof typeof calloutTones;
   title: string;
   children: React.ReactNode;
   action?: React.ReactNode;
}) {
   const { Icon, className } = calloutTones[tone];

   return (
      <Item
         size="sm"
         role={tone === 'danger' ? 'alert' : undefined}
         className={cn('items-start', className)}
      >
         <ItemMedia variant="icon">
            <Icon />
         </ItemMedia>
         <ItemContent className="min-w-0">
            <ItemTitle>{title}</ItemTitle>
            <ItemDescription className="line-clamp-none wrap-break-word">
               {children}
            </ItemDescription>
         </ItemContent>
         {action ? <ItemActions>{action}</ItemActions> : null}
      </Item>
   );
}

/** What staff should know or decide about the order. */
export function OrderCardCallouts({
   order,
   renderFailureAction,
}: {
   order: OrderModel['original'];
   /** What staff can do about a change that couldn't be saved. */
   renderFailureAction?: (
      failure: NonNullable<OrderModel['original']['importFailure']>,
   ) => React.ReactNode;
}) {
   const { importFailure } = order;

   return (
      <>
         {importFailure && !importFailure.dismissedAt ? (
            <Callout
               tone="danger"
               title="The channel’s last change isn’t here"
               action={renderFailureAction?.(importFailure)}
            >
               <span className="block">Reason: {importFailure.reason}</span>
               {isTracked(order.trackedOrder) ? 'Automata keeps trying. ' : null}
               {isRecorded(order.status)
                  ? 'Its latest parcels or cancellation may be missing here.'
                  : 'Compare the order with the channel before you use this copy.'}
            </Callout>
         ) : null}
         {isRefundNeeded(order) ? (
            <Callout tone="danger" title="Refund needed">
               The order was cancelled or lost items on the channel after it was
               recorded. Check whether the buyer got the money back, then record
               the refund. If you send the items anyway, restore them.
            </Callout>
         ) : null}
         {isCancelledAfterShipping(order) ? (
            <Callout tone="danger" title="Cancelled on the channel">
               It’s already shipped. If the parcel can still be stopped, mark its
               tracking number invalid and cancel the order. Otherwise record it,
               then refund it.
            </Callout>
         ) : null}
         {isCancelledAndRefunded(order) ? (
            <Callout tone="info" title="Cancelled on the channel">
               {order.buyerCancellation === 'OPEN' && order.sourceCancelledAt
                  ? `The buyer cancelled this order on ${format(order.sourceCancelledAt, 'd MMM, HH:mm')}`
                  : 'The seller cancelled this order on the channel'}
               , so nothing is left to send. If you still want to send items,
               restore them, even if you did that before.
            </Callout>
         ) : null}
         {order.status === 'CANCELLED' && order.cancelledAt ? (
            <Callout tone="info" title="Cancelled">
               {order.cancelledBy === 'CHANNEL' ? 'By the channel' : 'By staff'}{' '}
               on {format(order.cancelledAt, 'd MMM, HH:mm')}.
               {order.cancelledBy === 'STAFF' && order.sourceCancelledAt
                  ? ' The buyer cancelled it too.'
                  : null}
            </Callout>
         ) : null}
      </>
   );
}
