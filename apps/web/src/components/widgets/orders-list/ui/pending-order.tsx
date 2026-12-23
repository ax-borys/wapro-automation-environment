import type React from 'react';
import { ChangeParcelItems } from '@/components/features/change-parcel-items';
import { DismissFailure } from '@/components/features/dismiss-failure';
import { MarkTrackingNumber } from '@/components/features/mark-tracking-number';
import { OrderActions } from '@/components/features/order-actions';
import { PositionAction } from '@/components/features/position-action';
import { RecordOrder } from '@/components/features/record-order';
import { ConfirmRefund } from '@/components/features/refund-order';
import { Checkbox } from '@/components/ui/checkbox';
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
import type { OrderModel, OrderStage } from '@/entities/order';
import { getOrderStage, useOrdersStore } from '@/entities/order';

function railOf({ original }: OrderModel, stage: OrderStage) {
   if (stage === 'outdated' || stage === 'refund-needed') {
      return 'attention';
   }

   return original.status === 'PENDING' &&
      original.requiredDocumentType === 'INVOICE'
      ? 'invoice'
      : undefined;
}

/** An order to select and record. It stays here once it's recorded. */
export function PendingOrder({
   id,
   ...recordProps
}: { id: OrderModel['id'] } & Omit<
   React.ComponentProps<typeof RecordOrder>,
   'order'
>) {
   const order = useOrdersStore((s) => s.orders[id]);
   const setSelected = useOrdersStore((s) => s.setSelected);
   const { original } = order;
   const stage = getOrderStage(order);

   return (
      <OrderCard rail={railOf(order, stage)}>
         <OrderCardMain>
            <OrderCardHeader>
               <OrderCardTitle>
                  <Checkbox
                     className="cursor-pointer"
                     checked={order.isSelected}
                     onCheckedChange={(checked) =>
                        setSelected([id], checked === true)
                     }
                     aria-label="Select order"
                  />
                  <OrderCardName order={original} />
               </OrderCardTitle>
               <OrderCardAction>
                  <OrderActions orderId={id} />
               </OrderCardAction>
            </OrderCardHeader>
            <OrderCardCallouts
               order={original}
               renderFailureAction={(failure) => (
                  <DismissFailure failureId={failure.id}>
                     Use it as it is
                  </DismissFailure>
               )}
            />
            <OrderCardNotes order={original} />
            <OrderCardItems
               order={original}
               renderAction={(position) => (
                  <PositionAction order={original} position={position} />
               )}
            />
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
               {original.status === 'PENDING' ? (
                  <RecordOrder order={order} {...recordProps} />
               ) : (
                  <OrderCardOutcome order={original} />
               )}
               {stage === 'refund-needed' ? (
                  <ConfirmRefund order={original} />
               ) : null}
            </div>
         </OrderCardAside>
      </OrderCard>
   );
}
