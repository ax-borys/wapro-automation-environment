'use client';

import type { FullOrder } from '@wae/contract';
import { useState } from 'react';
import { HandCoinsIcon } from '@phosphor-icons/react';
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
import { Checkbox } from '@/components/ui/checkbox';
import { FieldError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { QuantityInput } from '@/components/ui/quantity-input';
import type { RefundLine } from '@/entities/order';
import {
   refundLinesOf,
   refundsOf,
   useOrderChanges,
   withQuantity,
} from '@/entities/order';
import { formatGrosze } from '@wae/lib';

/**
 * Records money given back for items, the delivery or as compensation. Starts
 * with what the channel removed, when that is why it was opened.
 */
export function RefundOrderDialog({
   order,
   onClosed,
}: {
   order: FullOrder;
   onClosed: () => void;
}) {
   const { refund } = useOrderChanges();
   const [lines, setLines] = useState(() => refundLinesOf(order));
   const [problem, setProblem] = useState<string | null>(null);

   const result = refundsOf(order, lines);

   const changeLine = (changed: RefundLine) => {
      setProblem(null);
      setLines((all) =>
         all.map((line) => (line.id === changed.id ? changed : line)),
      );
   };

   const save = async () => {
      if (result.refunds === undefined) {
         setProblem(result.problem);
         return false;
      }

      return refund({ orderId: order.id, refunds: result.refunds });
   };

   return (
      <AppDialog defaultOpen onSubmit={save} onClosed={onClosed}>
         <AppDialogContent className="sm:max-w-xl">
            <AppDialogHeader>
               <AppDialogTitle>
                  <HandCoinsIcon /> Refund order
               </AppDialogTitle>
               <AppDialogDescription>
                  Automata only writes the refund down. Send the money on the
                  sales channel. Items the buyer already has are also marked as
                  returned, which you can undo.
               </AppDialogDescription>
            </AppDialogHeader>
            <ul className="flex max-h-[50vh] flex-col divide-y overflow-y-auto">
               {lines.map((line) => (
                  <RefundRow key={line.id} line={line} onChange={changeLine} />
               ))}
            </ul>
            {/* Room for a two-line problem, so that it moves nothing. */}
            <div className="flex min-h-10 items-center justify-between gap-4 text-sm">
               {problem ? <FieldError>{problem}</FieldError> : <span />}
               <span className="shrink-0 font-medium tabular-nums">
                  To refund:{' '}
                  {result.total === undefined
                     ? '—'
                     : formatGrosze(result.total)}
               </span>
            </div>
            <AppDialogFooter>
               <AppDialogCancel />
               <AppDialogSubmit>Record refund</AppDialogSubmit>
            </AppDialogFooter>
         </AppDialogContent>
      </AppDialog>
   );
}

function RefundRow({
   line,
   onChange,
}: {
   line: RefundLine;
   onChange: (line: RefundLine) => void;
}) {
   const setQuantity = (quantity: number) =>
      onChange(withQuantity(line, quantity));

   return (
      <li className="flex items-center gap-4 py-3">
         <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate text-sm font-medium" title={line.title}>
               {line.title}
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
               Up to {formatGrosze(line.left)}
               {line.leftForRefunded > 0
                  ? `, ${formatGrosze(line.leftForRefunded)} of it for 0 more items`
                  : null}
            </span>
         </div>
         {line.kind === 'PRODUCT' ? (
            <QuantityInput
               label={`Refunded items of ${line.title}`}
               value={line.quantity}
               max={line.maxQuantity}
               onChange={setQuantity}
            />
         ) : (
            <Checkbox
               aria-label={`Refund ${line.title}`}
               checked={line.quantity > 0}
               onCheckedChange={(checked) => setQuantity(checked ? 1 : 0)}
            />
         )}
         <Input
            aria-label={`Amount for ${line.title}, in zł`}
            className="w-28 shrink-0 text-right tabular-nums"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            disabled={line.quantity === 0 && line.leftForRefunded === 0}
            value={line.amount}
            onChange={(e) => onChange({ ...line, amount: e.target.value })}
         />
      </li>
   );
}
