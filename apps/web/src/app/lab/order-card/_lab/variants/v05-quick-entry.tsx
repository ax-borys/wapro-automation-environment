'use client';

import { useState } from 'react';
import {
   CashRegisterIcon,
   InvoiceIcon,
   LightningIcon,
} from '@phosphor-icons/react';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Kbd } from '@/components/ui/kbd';
import { cn } from '@/lib/utils';
import type { LabOrder } from '../demo-orders';
import {
   DeliveryBlock,
   DocumentLabel,
   DocumentNumbers,
   LinkOfferButton,
   OrderLink,
   OrderMenu,
   OrderNotes,
   PaymentLabel,
   PositionTitle,
   RecipientBlock,
   RecordButton,
   StatusChip,
   Thumb,
   formatPln,
   getDocumentNumber,
   getTotals,
   lineGross,
   useLabOrder,
} from '../shared';
import type { Lab } from '../shared';

const NEXT_FISCAL_NUMBER = 48_214;

/** Type the number and press Enter: it saves and records in one go. */
function QuickEntry({ lab }: { lab: Lab }) {
   const { order, stage } = lab;
   const invoice = order.documentType === 'INVOICE';
   const current = getDocumentNumber(order);
   const [value, setValue] = useState(current ? String(current) : '');
   const blocked = stage === 'blocked';

   return (
      <form
         className={cn(
            'flex flex-wrap items-center gap-3 rounded-lg border border-dashed p-3',
            blocked ? 'opacity-50' : 'border-foreground/25 bg-muted/40',
         )}
         onSubmit={(e) => {
            e.preventDefault();
            if (!value.trim() || blocked) {
               return;
            }
            lab.setNumber(value.trim());
            lab.record();
         }}
      >
         <label
            className="flex items-center gap-2 text-sm font-medium"
            htmlFor={`n-${order.id}`}
         >
            {invoice ? (
               <InvoiceIcon className="size-4" />
            ) : (
               <CashRegisterIcon className="size-4" />
            )}
            {invoice ? 'Invoice number' : 'Fiscal number'}
         </label>
         <Input
            id={`n-${order.id}`}
            disabled={blocked}
            value={value}
            inputMode={invoice ? 'text' : 'numeric'}
            placeholder={
               invoice ? 'FV 123/12/2026' : String(NEXT_FISCAL_NUMBER)
            }
            onChange={(e) => {
               if (invoice || /^\d*$/.test(e.target.value)) {
                  setValue(e.target.value);
               }
            }}
            className="h-10 w-44 font-mono text-base tabular-nums"
         />
         {!invoice && !value ? (
            <Button
               type="button"
               variant="ghost"
               size="sm"
               disabled={blocked}
               onClick={() => setValue(String(NEXT_FISCAL_NUMBER))}
            >
               <LightningIcon /> Use next ({NEXT_FISCAL_NUMBER})
            </Button>
         ) : null}
         <span className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
            <Kbd>Enter</Kbd> save &amp; record
         </span>
         <Button type="submit" disabled={blocked || !value.trim()}>
            {invoice ? 'Record invoice' : 'Record receipt'}
         </Button>
      </form>
   );
}

export function V05QuickEntry({ order: initial }: { order: LabOrder }) {
   const lab = useLabOrder(initial);
   const { order, stage } = lab;
   const totals = getTotals(order);
   const open =
      stage !== 'recorded' && stage !== 'cancelled' && stage !== 'recording';

   return (
      <article className="flex flex-col gap-3 rounded-xl border bg-card p-4">
         <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Checkbox
               checked={lab.isSelected}
               onCheckedChange={lab.toggleSelected}
            />
            <OrderLink order={order} />
            <StatusChip stage={stage} />
            <DocumentLabel order={order} />
            <PaymentLabel order={order} />
            <span className="ml-auto text-lg font-semibold tabular-nums">
               {formatPln(totals.gross)}
            </span>
            <OrderMenu lab={lab} />
         </header>

         <OrderNotes order={order} layout="row" />

         <ul className="flex flex-col gap-1.5">
            {order.positions.map((p) => (
               <li key={p.id} className="flex items-center gap-3 text-sm">
                  <Thumb position={p} className="size-7" />
                  <PositionTitle
                     position={p}
                     className="min-w-0 flex-1 truncate"
                  />
                  {!p.linkedProducts.length ? (
                     <LinkOfferButton lab={lab} position={p} />
                  ) : null}
                  <span className="text-muted-foreground tabular-nums">
                     ×{p.quantity} · {p.tax}%
                  </span>
                  <span className="w-24 text-right tabular-nums">
                     {formatPln(lineGross(p))}
                  </span>
               </li>
            ))}
         </ul>

         <div className="grid gap-3 sm:grid-cols-2">
            <RecipientBlock order={order} />
            <DeliveryBlock order={order} />
         </div>

         {open ? (
            <QuickEntry lab={lab} />
         ) : (
            <div className="flex items-center justify-between gap-3 rounded-lg bg-muted/40 p-3">
               <DocumentNumbers order={order} />
               <RecordButton lab={lab} />
            </div>
         )}
      </article>
   );
}
