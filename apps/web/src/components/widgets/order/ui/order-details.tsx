import { format } from 'date-fns';
import { formatGrosze } from '@wae/lib';
import { isRefundNeeded } from '@wae/kernel';
import { Button } from '@/components/ui/button';
import {
   OrderCardCallout,
   OrderCardDelivery,
   OrderCardNotes,
   OrderCardRecipient,
} from '@/components/ui/order-card';
import { Separator } from '@/components/ui/separator';
import type { OrderModel } from '@/entities/order';
import { formatFullname, useDismissFailure } from '@/entities/order';
import { OrderItems } from './order-items';
import { OrderParcels } from './order-parcels';

type Order = OrderModel['original'];

/** What was bought, who gets it, and what happened to it since. */
export function OrderDetails({ order }: { order: Order }) {
   const { fulfillment } = order;
   const person = fulfillment?.recipient ?? order.buyer;
   const pickupPoint = fulfillment?.pickupPoint;

   return (
      <>
         <OrderCallouts order={order} />
         <OrderCardNotes
            buyerNote={order.buyerNote}
            sellerNote={order.sellerNote}
         />
         <OrderItems order={order} />
         <OrderParcels order={order} />
         <OrderRefunds order={order} />
         <Separator className="mt-auto" />
         <div className="grid gap-4 sm:grid-cols-2">
            <OrderCardRecipient
               name={formatFullname(person)}
               placedAt={order.placedAt}
            />
            {fulfillment ? (
               <OrderCardDelivery
                  title={
                     pickupPoint?.name ??
                     pickupPoint?.externalId ??
                     fulfillment.deliveryMethod.name
                  }
                  address={
                     pickupPoint?.address ?? fulfillment.recipient.address
                  }
                  packages={fulfillment.packages}
               />
            ) : null}
         </div>
      </>
   );
}

function OrderCallouts({ order }: { order: Order }) {
   const dismissFailure = useDismissFailure();
   const { importFailure } = order;

   return (
      <>
         {importFailure && !importFailure.dismissedAt ? (
            <OrderCardCallout
               tone="danger"
               title="The channel’s last change isn’t here"
               action={
                  <Button
                     size="sm"
                     variant="outline"
                     onClick={() => void dismissFailure(importFailure.id)}
                  >
                     Use it as it is
                  </Button>
               }
            >
               <span className="block">Reason: {importFailure.reason}</span>
               Automata keeps trying. Compare the order with the channel before
               you use this copy.
            </OrderCardCallout>
         ) : null}
         {isRefundNeeded(order) ? (
            <OrderCardCallout tone="danger" title="Refund needed">
               The channel removed items after the parcel was created. Check
               whether the buyer got the money back, then record the refund.
            </OrderCardCallout>
         ) : null}
         {order.status === 'CANCELLED' && order.cancelledAt ? (
            <OrderCardCallout tone="info" title="Cancelled">
               {order.cancelledBy === 'CHANNEL' ? 'By the channel' : 'By staff'}{' '}
               on {format(order.cancelledAt, 'd MMM, HH:mm')}.
            </OrderCardCallout>
         ) : null}
      </>
   );
}

function OrderRefunds({ order }: { order: Order }) {
   if (!order.refunds.length) {
      return null;
   }

   const titles = new Map(order.positions.map((p) => [p.id, p.title]));

   return (
      <div className="flex flex-col gap-1 text-sm">
         <span className="text-xs text-muted-foreground">Refunds</span>
         <ul className="flex flex-col gap-0.5">
            {order.refunds.map(({ id, positionId, amount, createdAt }) => (
               <li key={id} className="flex items-baseline gap-3">
                  <span className="min-w-0 flex-1 truncate">
                     {positionId ? titles.get(positionId) : 'Compensation'}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                     {format(createdAt, 'd MMM, HH:mm')}
                  </span>
                  <span className="shrink-0 tabular-nums">
                     {formatGrosze(amount)}
                  </span>
               </li>
            ))}
         </ul>
      </div>
   );
}
