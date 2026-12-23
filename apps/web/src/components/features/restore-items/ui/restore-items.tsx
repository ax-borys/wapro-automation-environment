'use client';

import { useState } from 'react';
import { isRecorded } from '@wae/kernel';
import { ArrowCounterClockwiseIcon } from '@phosphor-icons/react';
import {
   AppDialog,
   AppDialogCancel,
   AppDialogContent,
   AppDialogDescription,
   AppDialogFooter,
   AppDialogHeader,
   AppDialogSubmit,
   AppDialogTitle,
   AppDialogTrigger,
} from '@/components/ui/app-dialog';
import { Button } from '@/components/ui/button';
import { QuantityInput } from '@/components/ui/quantity-input';
import type { OrderModel, PositionModel } from '@/entities/order';
import { useOrderChanges } from '@/entities/order';

/** Keeps items in the order that the channel cancelled, or staff refunded. */
export function RestoreItems({
   order,
   position,
   max,
}: {
   order: OrderModel['original'];
   position: PositionModel;
   /** How many items can be kept, with the ones kept already. */
   max: number;
}) {
   const { restoreItems } = useOrderChanges();
   const { restoredQuantity } = position;
   // Opening it usually means wanting all of them back.
   const suggested = restoredQuantity || max;
   const [quantity, setQuantity] = useState(suggested);

   return (
      <AppDialog
         onOpenChange={(open) => open && setQuantity(suggested)}
         onSubmit={() =>
            restoreItems({ positionId: position.id, quantity })
         }
      >
         <AppDialogTrigger asChild>
            <Button size="xs" variant="outline">
               <ArrowCounterClockwiseIcon />
               {restoredQuantity ? 'Change' : 'Restore'}
            </Button>
         </AppDialogTrigger>
         <AppDialogContent>
            <AppDialogHeader>
               <AppDialogTitle>
                  <ArrowCounterClockwiseIcon /> Restore items
               </AppDialogTitle>
               <AppDialogDescription>
                  {isRecorded(order.status)
                     ? 'Restored items stay in the order and are sent. A refund you recorded stays as it is.'
                     : 'The channel cancelled these items and may have given the money back already. Restored items go on the document, so check that the buyer still pays for them.'}
               </AppDialogDescription>
            </AppDialogHeader>
            <div className="flex items-center gap-4 text-sm">
               <span className="min-w-0 flex-1 truncate font-medium">
                  {position.title}
               </span>
               <QuantityInput
                  label="Restored items"
                  value={quantity}
                  max={max}
                  onChange={setQuantity}
               />
            </div>
            <AppDialogFooter>
               <AppDialogCancel />
               <AppDialogSubmit disabled={quantity === restoredQuantity} />
            </AppDialogFooter>
         </AppDialogContent>
      </AppDialog>
   );
}
