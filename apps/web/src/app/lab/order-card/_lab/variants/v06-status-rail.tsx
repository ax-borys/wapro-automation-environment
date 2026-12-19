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
   NotesIndicator,
   PaymentLabel,
   PositionTitle,
   RecipientBlock,
   RecordButton,
   Thumb,
   formatPln,
   getTotals,
   lineGross,
   lineNet,
   recipientName,
   stageMeta,
   useLabOrder,
} from '../shared';

/** A coloured edge and a status line say what to do; finished orders shrink to one line. */
export function V06StatusRail({ order: initial }: { order: LabOrder }) {
   const lab = useLabOrder(initial);
   const { order, stage } = lab;
   const totals = getTotals(order);
   const meta = stageMeta[stage];
   const finished = stage === 'recorded' || stage === 'cancelled';

   return (
      <article className="relative overflow-hidden rounded-xl border bg-card pl-1.5">
         <span className={cn('absolute inset-y-0 left-0 w-1.5', meta.rail)} />

         <div
            className={cn(
               'flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2 text-sm',
               finished && 'border-b-0',
            )}
         >
            <span className="font-semibold">{meta.label}</span>
            <span className="text-muted-foreground">{meta.hint(order)}</span>
            {finished ? (
               <span className="ml-auto flex items-center gap-4">
                  <OrderLink order={order} className="text-sm" />
                  <span className="text-muted-foreground">{recipientName(order)}</span>
                  <span className={cn('tabular-nums', stage === 'cancelled' && 'line-through')}>
                     {formatPln(totals.gross)}
                  </span>
                  <NotesIndicator order={order} />
                  <DocumentNumbers order={order} />
                  <OrderMenu lab={lab} />
               </span>
            ) : null}
         </div>

         {finished ? null : (
            <>
               <header className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 pt-3">
                  <Checkbox checked={lab.isSelected} onCheckedChange={lab.toggleSelected} />
                  <OrderLink order={order} />
                  <DocumentLabel order={order} />
                  <PaymentLabel order={order} />
                  <span className="ml-auto">
                     <OrderMenu lab={lab} />
                  </span>
               </header>

               <OrderNotes order={order} layout="row" className="px-4 pt-3" />

               <div className="grid gap-x-6 gap-y-3 px-4 py-3 md:grid-cols-[1fr_260px]">
                  <table className="w-full text-sm">
                     <tbody>
                        {order.positions.map((p) => (
                           <tr
                              key={p.id}
                              className={cn(!p.linkedProducts.length && 'bg-red-50/70 dark:bg-red-950/30')}
                           >
                              <td className="py-1.5 pl-1">
                                 <div className="flex items-center gap-2.5">
                                    <Thumb position={p} className="size-8" />
                                    <div className="min-w-0">
                                       <PositionTitle position={p} className="block truncate" />
                                       <LinkedState position={p} />
                                    </div>
                                    {!p.linkedProducts.length ? <LinkOfferButton lab={lab} position={p} /> : null}
                                 </div>
                              </td>
                              <td className="w-12 text-right tabular-nums">×{p.quantity}</td>
                              <td className="w-12 text-right text-muted-foreground tabular-nums">{p.tax}%</td>
                              <td className="w-24 text-right text-muted-foreground tabular-nums">{formatPln(lineNet(p))}</td>
                              <td className="w-24 pr-1 text-right tabular-nums">{formatPln(lineGross(p))}</td>
                           </tr>
                        ))}
                        <tr className="border-t font-medium">
                           <td className="py-1.5 pl-1">Total</td>
                           <td />
                           <td />
                           <td className="text-right text-muted-foreground tabular-nums">{formatPln(totals.net)}</td>
                           <td className="pr-1 text-right tabular-nums">{formatPln(totals.gross)}</td>
                        </tr>
                     </tbody>
                  </table>
                  <div className="flex flex-col gap-3">
                     <RecipientBlock order={order} />
                     <DeliveryBlock order={order} />
                  </div>
               </div>

               <footer className="flex items-center justify-end gap-2 border-t px-4 py-3">
                  <NumberPopoverButton lab={lab} />
                  <RecordButton lab={lab} />
               </footer>
            </>
         )}
      </article>
   );
}
