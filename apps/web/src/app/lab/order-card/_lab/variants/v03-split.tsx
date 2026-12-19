'use client';

import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';
import type { LabOrder } from '../demo-orders';
import {
   DeliveryBlock,
   DocumentLabel,
   DocumentNumbers,
   LinkOfferButton,
   LinkedState,
   NumberInput,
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
   stageMeta,
   useLabOrder,
} from '../shared';
import type { Lab } from '../shared';

/** What was bought on the left; everything needed to record it on the right. */
export function V03Split({ order }: { order: LabOrder }) {
   return <SplitCard lab={useLabOrder(order)} />;
}

/** The card itself; state comes from outside so a whole list can drive it. */
export function SplitCard({
   lab,
   recordShortcut,
}: {
   lab: Lab;
   recordShortcut?: { key: string; active: boolean };
}) {
   const { order, stage } = lab;
   const totals = getTotals(order);
   const isDone = stage === 'recorded' || stage === 'cancelled';

   return (
      <article
         className={cn(
            'relative grid overflow-hidden rounded-xl border bg-card md:grid-cols-[1fr_300px]',
            stage === 'cancelled' && 'opacity-60',
         )}
      >
         {/* Invoice orders take a different path than receipts; the rail flags them until they're done. */}
         {order.documentType === 'INVOICE' && !isDone ? (
            <span
               aria-hidden
               title="Requires invoice"
               className="absolute inset-y-0 left-0 w-1.5 bg-violet-500"
            />
         ) : null}
         <div className="flex min-w-0 flex-col gap-4 p-4">
            <header className="flex items-center gap-3">
               <Checkbox checked={lab.isSelected} onCheckedChange={lab.toggleSelected} />
               <OrderLink order={order} />
               <span className="ml-auto">
                  <OrderMenu lab={lab} />
               </span>
            </header>

            <OrderNotes order={order} />

            {/* VAT, qty and unit gross are what gets typed into the cash register, so they get their own columns. */}
            <table className="w-full table-fixed">
               <thead>
                  <tr className="border-b text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                     <th className="pb-2 text-left font-medium">Item</th>
                     <th className="w-16 pb-2 text-center font-medium">VAT</th>
                     <th className="w-16 pb-2 text-center font-medium">Qty</th>
                     <th className="w-32 pb-2 text-right font-medium">Gross / pc</th>
                  </tr>
               </thead>
               <tbody className="divide-y">
                  {order.positions.map((p) => (
                     <tr key={p.id}>
                        <td className="py-2.5 pr-3">
                           <div className="flex items-center gap-3">
                              <Thumb position={p} />
                              <div className="min-w-0 flex-1">
                                 <PositionTitle position={p} className="block truncate text-sm font-medium" />
                                 <LinkedState position={p} />
                              </div>
                              {!p.linkedProducts.length ? <LinkOfferButton lab={lab} position={p} /> : null}
                           </div>
                        </td>
                        <td className="text-center">
                           <span
                              className={cn(
                                 'inline-grid h-7 min-w-12 place-items-center rounded-md border px-1.5 text-sm font-semibold tabular-nums',
                                 p.tax === 23
                                    ? 'border-border text-foreground'
                                    : 'border-violet-300 bg-violet-50 text-violet-800 dark:border-violet-800 dark:bg-violet-950 dark:text-violet-200',
                              )}
                           >
                              {p.tax}%
                           </span>
                        </td>
                        <td className="text-center">
                           <span
                              className={cn(
                                 'inline-grid h-7 min-w-9 place-items-center rounded-md px-1.5 text-base font-semibold tabular-nums',
                                 // More than one unit is the easiest thing to miss when typing a receipt;
                                 // once the order is recorded or cancelled there is nothing left to type.
                                 p.quantity > 1 && !isDone
                                    ? 'bg-foreground text-background'
                                    : 'text-foreground',
                              )}
                           >
                              ×{p.quantity}
                           </span>
                        </td>
                        <td className="text-right">
                           {/* Price of one unit, as the cash register takes it. */}
                           <span className="block text-base font-semibold tabular-nums">
                              {formatPln(lineGross(p).divide(p.quantity))}
                           </span>
                        </td>
                     </tr>
                  ))}
               </tbody>
               <tfoot>
                  <tr className="border-t-2 border-foreground/15">
                     <td className="pt-2.5 text-sm font-medium" colSpan={3}>
                        Total
                     </td>
                     <td className="pt-2.5 text-right text-lg font-bold tabular-nums">
                        {formatPln(totals.gross)}
                     </td>
                  </tr>
               </tfoot>
            </table>

            <div className="mt-auto grid gap-4 border-t pt-4 sm:grid-cols-2">
               <RecipientBlock order={order} />
               <DeliveryBlock order={order} />
            </div>
         </div>

         <aside className="flex flex-col gap-4 border-t bg-muted/40 p-4 md:border-t-0 md:border-l">
            <div className="flex flex-col gap-1.5">
               <StatusChip stage={stage} className="self-start" />
               <p className="text-xs text-muted-foreground">{stageMeta[stage].hint(order)}</p>
            </div>

            <div className="flex flex-col gap-1.5">
               <DocumentLabel order={order} />
               <PaymentLabel order={order} />
            </div>

            <dl className="grid grid-cols-2 gap-y-1 text-sm">
               <dt className="text-muted-foreground">Net</dt>
               <dd className="text-right tabular-nums">{formatPln(totals.net)}</dd>
               <dt className="text-muted-foreground">VAT</dt>
               <dd className="text-right tabular-nums">{formatPln(totals.vat)}</dd>
               <dt className="font-medium">Gross</dt>
               <dd className="text-right text-lg font-semibold tabular-nums">
                  {formatPln(totals.gross)}
               </dd>
            </dl>

            <DocumentNumbers order={order} className="flex-col items-start" />

            <div className="mt-auto flex flex-col gap-2">
               {stage !== 'recorded' && stage !== 'cancelled' ? (
                  <NumberInput
                     key={String(getDocumentNumber(order))}
                     lab={lab}
                     className="[&_input]:w-full"
                  />
               ) : null}
               <RecordButton lab={lab} className="w-full" shortcut={recordShortcut} />
            </div>
         </aside>
      </article>
   );
}
