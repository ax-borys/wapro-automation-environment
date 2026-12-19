'use client';

import { CheckIcon } from '@phosphor-icons/react';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';
import type { LabOrder } from '../demo-orders';
import {
   DeliveryBlock,
   DocumentLabel,
   DocumentNumbers,
   LinkOfferButton,
   NumberInput,
   OrderLink,
   OrderMenu,
   OrderNotes,
   PaymentLabel,
   PositionTitle,
   RecipientBlock,
   RecordButton,
   Thumb,
   formatPln,
   getDocumentNumber,
   getTotals,
   getUnlinked,
   lineGross,
   useLabOrder,
} from '../shared';
import type { Lab } from '../shared';

type StepState = 'done' | 'current' | 'todo';

function Step({
   index,
   title,
   state,
   children,
}: {
   index: number;
   title: string;
   state: StepState;
   children?: React.ReactNode;
}) {
   return (
      <li
         className={cn(
            'flex min-w-0 flex-1 flex-col gap-2 rounded-lg border p-3',
            state === 'current' && 'border-foreground/30 bg-muted/40',
            state === 'todo' && 'opacity-50',
         )}
      >
         <div className="flex items-center gap-2 text-sm font-medium">
            <span
               className={cn(
                  'grid size-5 shrink-0 place-items-center rounded-full text-[11px]',
                  state === 'done'
                     ? 'bg-green-600 text-white'
                     : state === 'current'
                       ? 'bg-foreground text-background'
                       : 'bg-muted text-muted-foreground',
               )}
            >
               {state === 'done' ? <CheckIcon weight="bold" className="size-3" /> : index}
            </span>
            {title}
         </div>
         {children}
      </li>
   );
}

function Steps({ lab }: { lab: Lab }) {
   const { order, stage } = lab;
   const unlinked = getUnlinked(order);
   const number = getDocumentNumber(order);
   const invoice = order.documentType === 'INVOICE';
   const linkedState: StepState = unlinked.length ? 'current' : 'done';
   const numberState: StepState = unlinked.length ? 'todo' : number ? 'done' : 'current';
   const recordState: StepState =
      stage === 'recorded' ? 'done' : stage === 'ready' || stage === 'recording' ? 'current' : 'todo';

   return (
      <ol className="flex flex-col gap-2 md:flex-row">
         <Step index={1} title="Offers linked" state={linkedState}>
            {unlinked.length ? (
               <div className="flex flex-col gap-1.5">
                  {unlinked.map((p) => (
                     <div key={p.id} className="flex items-center gap-2">
                        <span className="truncate text-xs text-muted-foreground">{p.title}</span>
                        <LinkOfferButton lab={lab} position={p} />
                     </div>
                  ))}
               </div>
            ) : (
               <p className="text-xs text-muted-foreground">
                  All {order.positions.length} items map to WAPRO products.
               </p>
            )}
         </Step>
         <Step index={2} title={invoice ? 'Invoice number' : 'Fiscal number'} state={numberState}>
            <NumberInput lab={lab} />
         </Step>
         <Step index={3} title="Record in WAPRO" state={recordState}>
            <RecordButton lab={lab} size="sm" className="self-start" />
         </Step>
      </ol>
   );
}

/** The card is a three-step checklist; whatever is next is highlighted. */
export function V02Stepper({ order: initial }: { order: LabOrder }) {
   const lab = useLabOrder(initial);
   const { order, stage } = lab;
   const totals = getTotals(order);

   return (
      <article
         className={cn(
            'flex flex-col gap-4 rounded-xl border bg-card p-4',
            stage === 'cancelled' && 'opacity-60',
         )}
      >
         <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Checkbox checked={lab.isSelected} onCheckedChange={lab.toggleSelected} />
            <OrderLink order={order} />
            <DocumentLabel order={order} />
            <PaymentLabel order={order} />
            <div className="ml-auto flex items-center gap-2">
               <DocumentNumbers order={order} />
               <OrderMenu lab={lab} />
            </div>
         </header>

         <OrderNotes order={order} layout="row" />

         {stage === 'cancelled' ? (
            <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
               Cancelled by the buyer — nothing to record.
            </p>
         ) : (
            <Steps lab={lab} />
         )}

         <div className="grid gap-4 md:grid-cols-[1.6fr_1fr]">
            <ul className="flex flex-col gap-2">
               {order.positions.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 text-sm">
                     <Thumb position={p} className="size-8" />
                     <PositionTitle position={p} className="min-w-0 flex-1 truncate" />
                     <span className="text-muted-foreground tabular-nums">
                        ×{p.quantity} · {p.tax}%
                     </span>
                     <span className="w-24 text-right font-medium tabular-nums">
                        {formatPln(lineGross(p))}
                     </span>
                  </li>
               ))}
               <li className="flex justify-end gap-6 border-t pt-2 text-sm">
                  <span className="text-muted-foreground">Net {formatPln(totals.net)}</span>
                  <span className="font-semibold">Total {formatPln(totals.gross)}</span>
               </li>
            </ul>
            <div className="flex flex-col gap-3 rounded-lg bg-muted/40 p-3">
               <RecipientBlock order={order} />
               <DeliveryBlock order={order} />
            </div>
         </div>
      </article>
   );
}
