'use client';

import type { FullOrder } from '@wae/contract';
import { maxReturnedQuantity } from '@wae/kernel';
import { useState } from 'react';
import { KeyReturnIcon } from '@phosphor-icons/react';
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
import { returnPositions, useOrderChanges } from '@/entities/order';

/**
 * How many of each item came back. Lowering a number takes back what was
 * recorded by mistake. Nothing is applied until it's saved.
 */
export function ReturnItemsDialog({
   order,
   onClosed,
}: {
   order: FullOrder;
   onClosed: () => void;
}) {
   const { setReturnedItems } = useOrderChanges();
   const [chosen, setChosen] = useState<Record<string, number>>({});

   const positions = returnPositions(order);
   const changed = positions.flatMap(({ id, returnedQuantity }) => {
      const quantity = chosen[id] ?? returnedQuantity;

      return quantity === returnedQuantity
         ? []
         : [{ positionId: id, quantity }];
   });

   return (
      <AppDialog
         defaultOpen
         onSubmit={() => setReturnedItems({ positions: changed })}
         onClosed={onClosed}
      >
         <AppDialogContent className="sm:max-w-xl">
            <AppDialogHeader>
               <AppDialogTitle>
                  <KeyReturnIcon /> Returned items
               </AppDialogTitle>
               <AppDialogDescription>
                  Set how many of each item came back. This doesn’t give any
                  money back: refund the order for that.
               </AppDialogDescription>
            </AppDialogHeader>
            <ul className="flex max-h-[50vh] flex-col divide-y overflow-y-auto">
               {positions.map((position) => {
                  const recorded = position.returnedQuantity;

                  return (
                     <li
                        key={position.id}
                        className="flex items-center gap-4 py-3"
                     >
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                           <span
                              className="truncate text-sm font-medium"
                              title={position.title}
                           >
                              {position.title}
                           </span>
                           <span className="text-xs text-muted-foreground tabular-nums">
                              {recorded
                                 ? `${recorded} recorded as returned`
                                 : 'None recorded yet'}
                           </span>
                        </div>
                        <QuantityInput
                           label={`Returned items of ${position.title}`}
                           value={chosen[position.id] ?? recorded}
                           max={maxReturnedQuantity(order, position)}
                           onChange={(quantity) =>
                              setChosen((all) => ({
                                 ...all,
                                 [position.id]: quantity,
                              }))
                           }
                        />
                     </li>
                  );
               })}
            </ul>
            <AppDialogFooter>
               <AppDialogCancel />
               <AppDialogSubmit disabled={changed.length === 0} />
            </AppDialogFooter>
         </AppDialogContent>
      </AppDialog>
   );
}
