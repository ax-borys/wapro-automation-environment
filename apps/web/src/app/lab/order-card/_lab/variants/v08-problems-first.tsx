'use client';

import { CheckCircleIcon, WarningCircleIcon } from '@phosphor-icons/react';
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
   getTotals,
   getUnlinked,
   lineGross,
   stageMeta,
   useLabOrder,
} from '../shared';
import type { Lab } from '../shared';

/** Top banner lists what stops this order from being recorded, each with its fix. */
function Banner({ lab }: { lab: Lab }) {
   const { order, stage } = lab;
   const unlinked = getUnlinked(order);

   if (stage === 'recorded' || stage === 'cancelled' || stage === 'recording') {
      return (
         <div className="flex flex-wrap items-center gap-3 rounded-lg bg-muted/60 px-3 py-2 text-sm">
            <span className="font-medium">{stageMeta[stage].label}</span>
            <span className="text-muted-foreground">{stageMeta[stage].hint(order)}</span>
            <DocumentNumbers order={order} className="ml-auto" />
         </div>
      );
   }

   if (stage === 'ready') {
      return (
         <div className="flex flex-wrap items-center gap-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800 dark:bg-green-950 dark:text-green-200">
            <CheckCircleIcon className="size-5" weight="fill" />
            <span className="font-medium">Ready to record</span>
            <DocumentNumbers order={order} className="ml-auto" />
            <RecordButton lab={lab} size="sm" />
         </div>
      );
   }

   const invoice = order.documentType === 'INVOICE';
   return (
      <div className="flex flex-col gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
         <p className="flex items-center gap-2 font-medium">
            <WarningCircleIcon className="size-5" weight="fill" />
            {unlinked.length ? unlinked.length + 1 : 1} {unlinked.length ? 'things' : 'thing'} to do before recording
         </p>
         <ol className="flex flex-col gap-1.5 pl-7">
            {unlinked.map((p) => (
               <li key={p.id} className="flex flex-wrap items-center gap-2">
                  <span>
                     Link <span className="font-medium">{p.title}</span> to WAPRO products
                  </span>
                  <LinkOfferButton lab={lab} position={p} />
               </li>
            ))}
            <li className={cn('flex flex-wrap items-center gap-2', unlinked.length && 'opacity-60')}>
               <span>Enter the {invoice ? 'invoice' : 'fiscal'} number</span>
               <NumberInput lab={lab} className="[&_input]:h-8 [&_input]:bg-background" />
            </li>
         </ol>
      </div>
   );
}

export function V08ProblemsFirst({ order: initial }: { order: LabOrder }) {
   const lab = useLabOrder(initial);
   const { order } = lab;
   const totals = getTotals(order);

   return (
      <article className="flex flex-col gap-3 rounded-xl border bg-card p-4">
         <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Checkbox checked={lab.isSelected} onCheckedChange={lab.toggleSelected} />
            <OrderLink order={order} />
            <DocumentLabel order={order} />
            <PaymentLabel order={order} />
            <span className="ml-auto">
               <OrderMenu lab={lab} />
            </span>
         </header>

         <Banner lab={lab} />

         <OrderNotes order={order} layout="row" />

         <div className="grid gap-4 md:grid-cols-[1.5fr_1fr]">
            <ul className="flex flex-col gap-1.5">
               {order.positions.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 text-sm">
                     <Thumb position={p} className="size-7" />
                     <PositionTitle
                        position={p}
                        className={cn('min-w-0 flex-1 truncate', !p.linkedProducts.length && 'text-red-700 dark:text-red-400')}
                     />
                     <span className="text-muted-foreground tabular-nums">
                        ×{p.quantity} · {p.tax}%
                     </span>
                     <span className="w-24 text-right tabular-nums">{formatPln(lineGross(p))}</span>
                  </li>
               ))}
               <li className="flex justify-end gap-6 border-t pt-2 text-sm">
                  <span className="text-muted-foreground">Net {formatPln(totals.net)}</span>
                  <span className="font-semibold">Total {formatPln(totals.gross)}</span>
               </li>
            </ul>
            <div className="flex flex-col gap-3">
               <RecipientBlock order={order} />
               <DeliveryBlock order={order} />
            </div>
         </div>
      </article>
   );
}
