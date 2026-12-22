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
import { cn } from '@/lib/utils';

/** The order as it would be without the undone returns. */
const withoutReturns = (
   order: FullOrder,
   undone: ReadonlySet<string>,
): FullOrder => ({
   ...order,
   positions: order.positions.map((position) => ({
      ...position,
      returns: position.returns.filter(({ id }) => !undone.has(id)),
   })),
});

/**
 * Records items that came back, and undoes returns that didn't happen. Nothing
 * is applied until it's saved.
 */
export function ReturnItemsDialog({
   order,
   onClosed,
}: {
   order: FullOrder;
   onClosed: () => void;
}) {
   const { saveReturns } = useOrderChanges();
   const [undone, setUndone] = useState<ReadonlySet<string>>(new Set());
   // The new return's id is made once, so sending it again changes nothing.
   const [chosen, setChosen] = useState<
      Record<string, { id: string; quantity: number }>
   >({});

   const returnable = returnablePositions(withoutReturns(order, undone));
   const recorded = order.positions.flatMap(({ title, returns }) =>
      returns.map((item) => ({ ...item, title })),
   );
   // Keeping a return after all leaves fewer items than were chosen.
   const quantityOf = (position: (typeof returnable)[number]) =>
      Math.min(
         chosen[position.id]?.quantity ?? 0,
         returnableQuantity(position),
      );
   const newReturns = returnable.flatMap((position) => {
      const line = chosen[position.id];
      const quantity = quantityOf(position);

      return line && quantity
         ? [{ id: line.id, positionId: position.id, quantity }]
         : [];
   });

   const toggleUndone = (id: string) =>
      setUndone((ids) => {
         const next = new Set(ids);

         if (!next.delete(id)) {
            next.add(id);
         }

         return next;
      });

   const save = () =>
      saveReturns({
         orderId: order.id,
         returns: newReturns,
         undone: [...undone],
      });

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
                           value={quantityOf(position)}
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
                           <span
                              className={cn(
                                 'min-w-0 flex-1 truncate',
                                 undone.has(item.id) &&
                                    'text-muted-foreground line-through',
                              )}
                           >
                              {item.quantity} × {item.title}
                           </span>
                           <span className="shrink-0 text-xs text-muted-foreground">
                              {format(item.createdAt, 'd MMM, HH:mm')}
                              {item.refundId ? ', by a refund' : null}
                           </span>
                           <Button
                              size="sm"
                              variant="ghost"
                              className="w-20"
                              onClick={() => toggleUndone(item.id)}
                           >
                              {undone.has(item.id) ? (
                                 'Keep'
                              ) : (
                                 <>
                                    <ArrowCounterClockwiseIcon /> Undo
                                 </>
                              )}
                           </Button>
                        </li>
                     ))}
                  </ul>
               </div>
            ) : null}
            <AppDialogFooter>
               <AppDialogCancel />
               <AppDialogSubmit disabled={!newReturns.length && !undone.size} />
            </AppDialogFooter>
         </AppDialogContent>
      </AppDialog>
   );
}
