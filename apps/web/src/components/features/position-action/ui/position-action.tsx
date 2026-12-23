'use client';

import { LinkIcon } from '@phosphor-icons/react';
import { restorableQuantity } from '@wae/kernel';
import { EditOffer } from '@/components/features/edit-offer';
import { MapDeliveryMethod } from '@/components/features/map-delivery-method';
import { RestoreItems } from '@/components/features/restore-items';
import { Button } from '@/components/ui/button';
import type { OrderModel, PositionModel } from '@/entities/order';
import { isMissingProduct } from '@/entities/order';

const linkButton = (
   <Button size="xs" variant="destructive">
      <LinkIcon /> Link
   </Button>
);

/** What staff can do with the position: link it, or keep removed items. */
export function PositionAction({
   order,
   position,
}: {
   order: OrderModel['original'];
   position: PositionModel;
}) {
   const { offer, deliveryMethod } = position;
   const restorable = restorableQuantity(order, position);

   if (order.status === 'PENDING' && isMissingProduct(position)) {
      if (offer) {
         return (
            <EditOffer offer={offer} linkedProducts={[]} trigger={linkButton} />
         );
      }

      return deliveryMethod ? (
         <MapDeliveryMethod method={deliveryMethod} trigger={linkButton} />
      ) : null;
   }

   return restorable > 0 ? (
      <RestoreItems order={order} position={position} max={restorable} />
   ) : null;
}
