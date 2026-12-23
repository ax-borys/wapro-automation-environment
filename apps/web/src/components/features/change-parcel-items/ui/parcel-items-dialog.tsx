'use client';

import { PackageIcon } from '@phosphor-icons/react';
import { itemsOf, leftQuantity } from '@wae/kernel';
import { useState } from 'react';
import {
   AppDialog,
   AppDialogCancel,
   AppDialogContent,
   AppDialogDescription,
   AppDialogFooter,
   AppDialogHeader,
   AppDialogSubmit,
   AppDialogTitle,
} from '@/components/ui/app-dialog';
import { QuantityInput } from '@/components/ui/quantity-input';
import type { OrderModel, ShipmentModel } from '@/entities/order';
import { useOrderChanges } from '@/entities/order';

/** How many of each item the parcel holds. Applied only when it's saved. */
export function ParcelItemsDialog({
   order,
   shipment,
   onClosed,
}: {
   order: OrderModel['original'];
   shipment: ShipmentModel;
   onClosed: () => void;
}) {
   const { setShipmentItems } = useOrderChanges();
   const [chosen, setChosen] = useState<Record<string, number>>({});

   const held = new Map(
      itemsOf(order, shipment).map(({ position, quantity }) => [
         position.id,
         quantity ?? 0,
      ]),
   );
   const positions = order.positions.filter(
      (p) => p.kind === 'PRODUCT' && (held.has(p.id) || leftQuantity(p)),
   );
   const changed = positions.flatMap(({ id }) => {
      const now = held.get(id) ?? 0;
      const quantity = chosen[id] ?? now;

      return quantity === now ? [] : [{ positionId: id, quantity }];
   });

   return (
      <AppDialog
         defaultOpen
         onSubmit={() =>
            setShipmentItems({ shipmentId: shipment.id, items: changed })
         }
         onClosed={onClosed}
      >
         <AppDialogContent className="sm:max-w-xl">
            <AppDialogHeader>
               <AppDialogTitle>
                  <PackageIcon /> Items in this parcel
               </AppDialogTitle>
               <AppDialogDescription>
                  {shipment.trackingNumbers.map((n) => n.number).join(', ')}.
                  The channel won’t overwrite what you change here.
               </AppDialogDescription>
            </AppDialogHeader>
            <ul className="flex max-h-[50vh] flex-col divide-y overflow-y-auto">
               {positions.map((position) => (
                  <li
                     key={position.id}
                     className="flex items-center gap-4 py-3"
                  >
                     <span
                        className="min-w-0 flex-1 truncate text-sm font-medium"
                        title={position.title}
                     >
                        {position.title}
                     </span>
                     {position.returnedQuantity > 0 ? (
                        <span className="text-xs text-muted-foreground">
                           Came back: undo its return first
                        </span>
                     ) : (
                        <QuantityInput
                           label={`${position.title} in this parcel`}
                           value={
                              chosen[position.id] ?? held.get(position.id) ?? 0
                           }
                           max={leftQuantity(position)}
                           onChange={(quantity) =>
                              setChosen((all) => ({
                                 ...all,
                                 [position.id]: quantity,
                              }))
                           }
                        />
                     )}
                  </li>
               ))}
            </ul>
            <AppDialogFooter>
               <AppDialogCancel />
               <AppDialogSubmit disabled={changed.length === 0} />
            </AppDialogFooter>
         </AppDialogContent>
      </AppDialog>
   );
}
