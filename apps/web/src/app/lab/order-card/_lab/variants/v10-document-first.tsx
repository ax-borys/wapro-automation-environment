'use client';

import { InvoiceIcon, ReceiptIcon } from '@phosphor-icons/react';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';
import type { LabOrder } from '../demo-orders';
import {
   DeliveryBlock,
   DocumentNumbers,
   LinkOfferButton,
   LinkedState,
   NumberInput,
   OrderLink,
   OrderMenu,
   OrderNotes,
   PaymentLabel,
   PositionTitle,
   RecordButton,
   StatusChip,
   Thumb,
   formatDate,
   formatPln,
   getTotals,
   lineGross,
   lineNet,
   recipientName,
   useLabOrder,
} from '../shared';
import type { Lab } from '../shared';

/** Switch receipt ↔ invoice right on the card instead of inside the ⋮ menu. */
function DocumentSwitch({ lab }: { lab: Lab }) {
   const { order, stage } = lab;
   const locked = stage === 'recorded' || stage === 'cancelled' || stage === 'recording';
   const options = [
      { value: 'RECEIPT', label: 'Receipt', Icon: ReceiptIcon },
      { value: 'INVOICE', label: 'Invoice', Icon: InvoiceIcon },
   ] as const;

   return (
      <div role="radiogroup" aria-label="Document" className="inline-flex rounded-lg bg-muted p-0.5">
         {options.map(({ value, label, Icon }) => {
            const active = order.documentType === value;
            return (
               <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={locked && !active}
                  onClick={() => lab.setDocumentType(value)}
                  className={cn(
                     'inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-muted-foreground transition-colors disabled:opacity-40',
                     active && 'bg-background text-foreground shadow-sm',
                     !locked && !active && 'cursor-pointer hover:text-foreground',
                  )}
               >
                  <Icon className="size-4" /> {label}
               </button>
            );
         })}
      </div>
   );
}

export function V10DocumentFirst({ order: initial }: { order: LabOrder }) {
   const lab = useLabOrder(initial);
   const { order, stage } = lab;
   const totals = getTotals(order);
   const invoice = order.documentType === 'INVOICE';
   const company = order.recipient.companyName;

   return (
      <article className={cn('rounded-xl border bg-card', stage === 'cancelled' && 'opacity-60')}>
         <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-3">
            <Checkbox checked={lab.isSelected} onCheckedChange={lab.toggleSelected} />
            <OrderLink order={order} />
            <StatusChip stage={stage} />
            <span className="ml-auto text-xs text-muted-foreground">
               Prepared {formatDate(order.preparedAt)}
            </span>
            <OrderMenu lab={lab} />
         </header>

         <section
            className={cn(
               'grid gap-4 px-4 py-4 md:grid-cols-[auto_1fr_auto] md:items-center',
               invoice ? 'bg-violet-50/60 dark:bg-violet-950/30' : 'bg-muted/30',
            )}
         >
            <DocumentSwitch lab={lab} />
            <div className="min-w-0">
               <p className="text-xs text-muted-foreground">{invoice ? 'Bill to' : 'Customer'}</p>
               <p className="truncate font-medium">
                  {invoice && company ? company : recipientName(order)}
               </p>
               {invoice && !company ? (
                  <p className="text-xs text-amber-700 dark:text-amber-300">
                     No company name on the order. Check the buyer details on Allegro.
                  </p>
               ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2 md:justify-end">
               {stage === 'recorded' || stage === 'cancelled' ? (
                  <DocumentNumbers order={order} />
               ) : (
                  <NumberInput lab={lab} />
               )}
               <RecordButton lab={lab} />
            </div>
         </section>

         <OrderNotes order={order} layout="row" className="px-4 pt-4" />

         <div className="grid gap-4 px-4 py-4 md:grid-cols-[1.6fr_1fr]">
            <table className="w-full text-sm">
               <thead className="text-xs text-muted-foreground">
                  <tr>
                     <th className="pb-1.5 text-left font-medium">Item</th>
                     <th className="w-12 pb-1.5 text-right font-medium">Qty</th>
                     <th className="w-12 pb-1.5 text-right font-medium">VAT</th>
                     <th className="w-24 pb-1.5 text-right font-medium">Net</th>
                     <th className="w-24 pb-1.5 text-right font-medium">Gross</th>
                  </tr>
               </thead>
               <tbody>
                  {order.positions.map((p) => (
                     <tr key={p.id} className="border-t">
                        <td className="py-1.5">
                           <div className="flex items-center gap-2">
                              <Thumb position={p} className="size-7" />
                              <div className="min-w-0">
                                 <PositionTitle position={p} className="block truncate" />
                                 <LinkedState position={p} />
                              </div>
                              {!p.linkedProducts.length ? <LinkOfferButton lab={lab} position={p} /> : null}
                           </div>
                        </td>
                        <td className="text-right tabular-nums">×{p.quantity}</td>
                        <td className="text-right text-muted-foreground tabular-nums">{p.tax}%</td>
                        <td className="text-right text-muted-foreground tabular-nums">{formatPln(lineNet(p))}</td>
                        <td className="text-right tabular-nums">{formatPln(lineGross(p))}</td>
                     </tr>
                  ))}
                  <tr className="border-t font-medium">
                     <td className="py-1.5">Total</td>
                     <td />
                     <td />
                     <td className="text-right text-muted-foreground tabular-nums">{formatPln(totals.net)}</td>
                     <td className="text-right tabular-nums">{formatPln(totals.gross)}</td>
                  </tr>
               </tbody>
            </table>
            <div className="flex flex-col gap-3">
               <PaymentLabel order={order} />
               <DeliveryBlock order={order} />
            </div>
         </div>
      </article>
   );
}
