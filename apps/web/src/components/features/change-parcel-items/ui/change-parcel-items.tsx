'use client';

import { PencilSimpleIcon } from '@phosphor-icons/react';
import { isValidShipment, parcelProblem } from '@wae/kernel';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { OrderModel, ShipmentModel } from '@/entities/order';
import { ParcelItemsDialog } from './parcel-items-dialog';

/** Corrects what a parcel holds. Nothing when it can't be changed. */
export function ChangeParcelItems({
   order,
   shipment,
}: {
   order: OrderModel['original'];
   shipment: ShipmentModel;
}) {
   const [isOpen, setIsOpen] = useState(false);

   if (!isValidShipment(shipment) || parcelProblem(order) !== null) {
      return null;
   }

   return (
      <>
         <Button
            size="xs"
            variant="ghost"
            className="ml-auto shrink-0 text-muted-foreground"
            onClick={() => setIsOpen(true)}
         >
            <PencilSimpleIcon /> Change items
         </Button>
         {isOpen ? (
            <ParcelItemsDialog
               order={order}
               shipment={shipment}
               onClosed={() => setIsOpen(false)}
            />
         ) : null}
      </>
   );
}
