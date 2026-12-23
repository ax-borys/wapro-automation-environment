import { ChangeParcelItems } from '@/components/features/change-parcel-items';
import { DismissFailure } from '@/components/features/dismiss-failure';
import { MarkTrackingNumber } from '@/components/features/mark-tracking-number';
import { PositionAction } from '@/components/features/position-action';
import {
   OrderCardCallouts,
   OrderCardContacts,
   OrderCardItems,
   OrderCardNotes,
   OrderCardParcels,
   OrderCardRefunds,
} from '@/components/ui/order-card';
import { Separator } from '@/components/ui/separator';
import type { OrderModel } from '@/entities/order';

/** What the table's row doesn't show. Staff may have restored the order. */
export function FinishedOrder({ order }: { order: OrderModel['original'] }) {
   return (
      <div className="flex flex-col gap-4 px-6 py-4 whitespace-normal">
         <OrderCardCallouts
            order={order}
            renderFailureAction={(failure) => (
               <DismissFailure failureId={failure.id}>
                  Use it as it is
               </DismissFailure>
            )}
         />
         <OrderCardNotes order={order} />
         <OrderCardItems
            order={order}
            renderAction={(position) => (
               <PositionAction order={order} position={position} />
            )}
         />
         <OrderCardParcels
            order={order}
            renderItemsAction={(shipment) => (
               <ChangeParcelItems order={order} shipment={shipment} />
            )}
            renderAction={(number, shipment) => (
               <MarkTrackingNumber
                  order={order}
                  shipment={shipment}
                  number={number}
               />
            )}
         />
         <OrderCardRefunds order={order} />
         <Separator className="mt-auto" />
         <OrderCardContacts order={order} />
      </div>
   );
}
