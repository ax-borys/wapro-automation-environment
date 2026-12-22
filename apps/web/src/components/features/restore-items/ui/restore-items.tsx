'use client';

import { useState } from 'react';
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
import type { PositionModel } from '@/entities/order';
import { useOrderChanges } from '@/entities/order';

/** Keeps items in the order that the channel removed. */
export function RestoreItems({
   orderId,
   position,
   max,
}: {
   orderId: string;
   position: PositionModel;
   /** How many items the channel removed. */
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
            restoreItems({ orderId, positionId: position.id, quantity })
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
                  <ArrowCounterClockwiseIcon /> Restore removed items
               </AppDialogTitle>
               <AppDialogDescription>
                  The channel removed these items and may have given the money
                  back already. Restored items go on the document, so check that
                  the buyer still pays for them.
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
