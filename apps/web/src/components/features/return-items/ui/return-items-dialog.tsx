'use client';

import type { FullOrder } from '@wae/contract';
import { newId } from '@wae/lib';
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
import {
   maxReturnedQuantity,
   returnChanges,
   returnedQuantity,
   returnPositions,
   useOrderChanges,
} from '@/entities/order';

/**
 * How many of each item came back. Lowering a number undoes returns that
 * didn't happen. Nothing is applied until it's saved.
 */
export function ReturnItemsDialog({
   order,
   onClosed,
}: {
   order: FullOrder;
   onClosed: () => void;
}) {
   const { saveReturns } = useOrderChanges();
   // The new return's id is made once, so sending it again changes nothing.
   const [chosen, setChosen] = useState<
      Record<string, { id: string; quantity: number }>
   >({});

   const positions = returnPositions(order);
   const changes = positions.flatMap((position) => {
      const line = chosen[position.id];

      return line
         ? [
              {
                 id: line.id,
                 positionId: position.id,
                 ...returnChanges(position, line.quantity),
              },
           ]
         : [];
   });
   const undone = changes.flatMap((change) => change.undone);
   const returns = changes.flatMap(({ id, positionId, added }) =>
      added > 0 ? [{ id, positionId, quantity: added }] : [],
   );

   return (
      <AppDialog
         defaultOpen
         onSubmit={() => saveReturns({ orderId: order.id, returns, undone })}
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
                  const recorded = returnedQuantity(position);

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
                           value={chosen[position.id]?.quantity ?? recorded}
                           max={maxReturnedQuantity(position)}
                           onChange={(quantity) =>
                              setChosen((all) => ({
                                 ...all,
                                 [position.id]: {
                                    id: all[position.id]?.id ?? newId(),
                                    quantity,
                                 },
                              }))
                           }
                        />
                     </li>
                  );
               })}
            </ul>
            <AppDialogFooter>
               <AppDialogCancel />
               <AppDialogSubmit disabled={!returns.length && !undone.length} />
            </AppDialogFooter>
         </AppDialogContent>
      </AppDialog>
   );
}
