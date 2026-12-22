'use client';

import type { FullOrder } from '@wae/contract';
import { returnableQuantity } from '@wae/kernel';
import { newId } from '@wae/lib';
import { format } from 'date-fns';
import { useState } from 'react';
import { ArrowCounterClockwiseIcon, KeyReturnIcon } from '@phosphor-icons/react';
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
import { Button } from '@/components/ui/button';
import { QuantityInput } from '@/components/ui/quantity-input';
import { returnablePositions, useOrderChanges } from '@/entities/order';

/** Records items that came back, and undoes returns that didn't happen. */
export function ReturnItemsDialog({
   order,
   onClosed,
}: {
   order: FullOrder;
   onClosed: () => void;
}) {
   const { recordReturn, undoReturn } = useOrderChanges();
   // The new return's id is made once, so sending it again changes nothing.
   const [chosen, setChosen] = useState<
      Record<string, { id: string; quantity: number }>
   >({});

   const returnable = returnablePositions(order);
   const recorded = order.positions.flatMap(({ title, returns }) =>
      returns.map((item) => ({ ...item, title })),
   );
   const newReturns = returnable.flatMap(({ id: positionId }) => {
      const line = chosen[positionId];

      return line?.quantity ? [{ ...line, positionId }] : [];
   });

   const save = async () => {
      for (const line of newReturns) {
         if (!(await recordReturn({ orderId: order.id, ...line }))) {
            return false;
         }
      }

      return true;
   };

   return (
      <AppDialog defaultOpen onSubmit={save} onClosed={onClosed}>
         <AppDialogContent className="sm:max-w-xl">
            <AppDialogHeader>
               <AppDialogTitle>
                  <KeyReturnIcon /> Returned items
               </AppDialogTitle>
               <AppDialogDescription>
                  Write down what came back. This doesn’t give any money back:
                  refund the order for that.
               </AppDialogDescription>
            </AppDialogHeader>
            {returnable.length ? (
               <ul className="flex max-h-[35vh] flex-col divide-y overflow-y-auto">
                  {returnable.map((position) => (
                     <li
                        key={position.id}
                        className="flex items-center gap-4 py-3 text-sm"
                     >
                        <span
                           className="min-w-0 flex-1 truncate font-medium"
                           title={position.title}
                        >
                           {position.title}
                        </span>
                        <QuantityInput
                           label={`Returned items of ${position.title}`}
                           value={chosen[position.id]?.quantity ?? 0}
                           max={returnableQuantity(position)}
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
                  ))}
               </ul>
            ) : null}
            {recorded.length ? (
               <div className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground">
                     Already recorded
                  </span>
                  <ul className="flex max-h-[25vh] flex-col overflow-y-auto">
                     {recorded.map((item) => (
                        <li
                           key={item.id}
                           className="flex items-center gap-3 text-sm"
                        >
                           <span className="min-w-0 flex-1 truncate">
                              {item.quantity} × {item.title}
                           </span>
                           <span className="shrink-0 text-xs text-muted-foreground">
                              {format(item.createdAt, 'd MMM, HH:mm')}
                              {item.refundId ? ', by a refund' : null}
                           </span>
                           <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                 void undoReturn({
                                    orderId: order.id,
                                    returnId: item.id,
                                 })
                              }
                           >
                              <ArrowCounterClockwiseIcon /> Undo
                           </Button>
                        </li>
                     ))}
                  </ul>
               </div>
            ) : null}
            <AppDialogFooter>
               <AppDialogCancel>Close</AppDialogCancel>
               <AppDialogSubmit disabled={!newReturns.length}>
                  Record return
               </AppDialogSubmit>
            </AppDialogFooter>
         </AppDialogContent>
      </AppDialog>
   );
}
