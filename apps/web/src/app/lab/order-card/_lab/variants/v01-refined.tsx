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
   NumberPopoverButton,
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
   getTotals,
   lineGross,
   lineNet,
   useLabOrder,
} from '../shared';

/** Same anatomy as today, with one status chip, quiet metadata and correct totals. */
export function V01Refined({ order: initial }: { order: LabOrder }) {
   const lab = useLabOrder(initial);
   const { order, stage } = lab;
   const totals = getTotals(order);
   const done = stage === 'recorded' || stage === 'cancelled';

   return (
      <article className={cn('rounded-xl border bg-card', done && 'opacity-70')}>
         <header className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 pt-4">
            <Checkbox checked={lab.isSelected} onCheckedChange={lab.toggleSelected} />
            <OrderLink order={order} />
            <StatusChip stage={stage} />
            <div className="flex items-center gap-4">
               <DocumentLabel order={order} />
               <PaymentLabel order={order} />
            </div>
            <div className="ml-auto flex items-center gap-2">
               <DocumentNumbers order={order} />
               <OrderMenu lab={lab} />
            </div>
         </header>

         <OrderNotes order={order} layout="row" className="px-4 pt-3" />

         <table className="mt-3 w-full table-fixed text-sm">
            <thead className="text-xs text-muted-foreground">
               <tr className="border-b">
                  <th className="px-4 py-2 text-left font-medium">Item</th>
                  <th className="w-16 py-2 text-right font-medium">Qty</th>
                  <th className="w-16 py-2 text-right font-medium">VAT</th>
                  <th className="w-28 py-2 text-right font-medium">Net</th>
                  <th className="w-28 px-4 py-2 text-right font-medium">Gross</th>
               </tr>
            </thead>
            <tbody>
               {order.positions.map((p) => (
                  <tr key={p.id} className="border-b last:border-0">
                     <td className="px-4 py-2">
                        <div className="flex items-center gap-3">
                           <Thumb position={p} />
                           <div className="min-w-0">
                              <PositionTitle position={p} className="block truncate font-medium" />
                              <LinkedState position={p} />
                           </div>
                           {!p.linkedProducts.length ? (
                              <LinkOfferButton lab={lab} position={p} />
                           ) : null}
                        </div>
                     </td>
                     <td className="py-2 text-right tabular-nums">×{p.quantity}</td>
                     <td className="py-2 text-right tabular-nums text-muted-foreground">{p.tax}%</td>
                     <td className="py-2 text-right tabular-nums text-muted-foreground">
                        {formatPln(lineNet(p))}
                     </td>
                     <td className="px-4 py-2 text-right tabular-nums">{formatPln(lineGross(p))}</td>
                  </tr>
               ))}
            </tbody>
            <tfoot>
               <tr className="bg-muted/50 font-medium">
                  <td className="px-4 py-2" colSpan={3}>
                     Total
                  </td>
                  <td className="py-2 text-right tabular-nums text-muted-foreground">
                     {formatPln(totals.net)}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatPln(totals.gross)}</td>
               </tr>
            </tfoot>
         </table>

         <footer className="grid grid-cols-1 items-center gap-4 p-4 md:grid-cols-[1fr_1.4fr_auto]">
            <RecipientBlock order={order} />
            <DeliveryBlock order={order} />
            <div className="flex items-center justify-end gap-2">
               <NumberPopoverButton lab={lab} />
               <RecordButton lab={lab} />
            </div>
         </footer>
      </article>
   );
}
