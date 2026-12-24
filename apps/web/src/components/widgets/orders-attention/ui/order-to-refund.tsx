import { ChangeParcelItems } from '@/components/features/change-parcel-items';
import { MarkTrackingNumber } from '@/components/features/mark-tracking-number';
import { OrderActions } from '@/components/features/order-actions';
import { ConfirmRefund } from '@/components/features/refund-order';
import {
   OrderCard,
   OrderCardAction,
   OrderCardAside,
   OrderCardCallouts,
   OrderCardContacts,
   OrderCardDocumentNumbers,
   OrderCardFacts,
   OrderCardHeader,
   OrderCardItems,
   OrderCardMain,
   OrderCardName,
   OrderCardNotes,
   OrderCardOutcome,
   OrderCardParcels,
   OrderCardRefunds,
   OrderCardStatus,
   OrderCardTitle,
   OrderCardTotals,
} from '@/components/ui/order-card';
import { Separator } from '@/components/ui/separator';
import type { OrderModel } from '@/entities/order';
import { getOrderStage } from '@/entities/order';

/**
 * A recorded order whose refund staff have to confirm. It stays here once
 * that's done.
 */
export function OrderToRefund({ order }: { order: OrderModel }) {
   const { original } = order;
   const isRefundNeeded = getOrderStage(order) === 'refund-needed';

   return (
      <OrderCard rail={isRefundNeeded ? 'attention' : undefined}>
         <OrderCardMain>
            <OrderCardHeader>
               <OrderCardTitle>
                  <OrderCardName order={original} />
               </OrderCardTitle>
               <OrderCardAction>
                  <OrderActions orderId={order.id} />
               </OrderCardAction>
            </OrderCardHeader>
            <OrderCardCallouts order={original} />
            <OrderCardNotes order={original} />
            <OrderCardItems order={original} />
            <OrderCardParcels
               order={original}
               renderItemsAction={(shipment) => (
                  <ChangeParcelItems order={original} shipment={shipment} />
               )}
               renderAction={(number, shipment) => (
                  <MarkTrackingNumber
                     order={original}
                     shipment={shipment}
                     number={number}
                  />
               )}
            />
            <OrderCardRefunds order={original} />
            <Separator className="mt-auto" />
            <OrderCardContacts order={original} />
         </OrderCardMain>
         <OrderCardAside>
            <OrderCardStatus order={order} />
            <OrderCardFacts order={original} />
            <OrderCardTotals order={original} />
            <OrderCardDocumentNumbers order={original} />
            <div className="mt-auto flex flex-col gap-2">
               <OrderCardOutcome order={original} />
               {isRefundNeeded ? <ConfirmRefund order={original} /> : null}
            </div>
         </OrderCardAside>
      </OrderCard>
   );
}
