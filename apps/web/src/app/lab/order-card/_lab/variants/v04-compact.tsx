'use client';

import { useState } from 'react';
import { CaretDownIcon } from '@phosphor-icons/react';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import {
   Collapsible,
   CollapsibleContent,
   CollapsibleTrigger,
} from '@/components/ui/collapsible';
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
   NotesIndicator,
   PaymentLabel,
   PositionTitle,
   RecordButton,
   Thumb,
   formatDate,
   formatPln,
   getTotals,
   lineGross,
   lineNet,
   recipientName,
   stageMeta,
   useLabOrder,
} from '../shared';

/** One dense line per order for working through many; details on demand. */
export function V04Compact({ order: initial }: { order: LabOrder }) {
   const lab = useLabOrder(initial);
   const { order, stage } = lab;
   const totals = getTotals(order);
   const [open, setOpen] = useState(stage === 'blocked');
   const products = order.positions.filter((p) => p.kind === 'product');

   return (
      <Collapsible open={open} onOpenChange={setOpen} asChild>
         <article
            className={cn(
               'rounded-lg border bg-card',
               (stage === 'recorded' || stage === 'cancelled') && 'bg-muted/30 text-muted-foreground',
            )}
         >
            <div className="flex items-center gap-3 px-3 py-2">
               <Checkbox checked={lab.isSelected} onCheckedChange={lab.toggleSelected} />
               <span
                  title={stageMeta[stage].label}
                  className={cn('size-2 shrink-0 rounded-full', stageMeta[stage].dot)}
               />
               <OrderLink order={order} className="w-36 shrink-0 text-sm" />
               <div className="w-44 min-w-0 shrink-0">
                  <p className="truncate text-sm font-medium text-foreground">{recipientName(order)}</p>
                  <p className="text-xs text-muted-foreground">{formatDate(order.preparedAt)}</p>
               </div>
               <div className="flex min-w-0 flex-1 items-center gap-2">
                  <div className="flex -space-x-2">
                     {products.slice(0, 3).map((p) => (
                        <Thumb key={p.id} position={p} className="size-7 ring-2 ring-card" />
                     ))}
                  </div>
                  <span className="truncate text-sm">
                     {products.length} {products.length === 1 ? 'item' : 'items'}
                     {stage === 'blocked' ? (
                        <span className="ml-2 text-red-600 dark:text-red-400">· offer not linked</span>
                     ) : null}
                  </span>
               </div>
               <NotesIndicator order={order} />
               <DocumentLabel order={order} iconOnly />
               <PaymentLabel order={order} iconOnly />
               <span className="w-24 text-right text-sm font-semibold tabular-nums text-foreground">
                  {formatPln(totals.gross)}
               </span>
               <div className="flex w-[300px] shrink-0 items-center justify-end gap-2">
                  {stage === 'recorded' ? (
                     <DocumentNumbers order={order} />
                  ) : stage !== 'cancelled' ? (
                     <NumberInput lab={lab} className="[&_input]:h-8 [&_input]:w-28" />
                  ) : null}
                  <RecordButton lab={lab} size="sm" />
               </div>
               <OrderMenu lab={lab} />
               <CollapsibleTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label={open ? 'Hide details' : 'Show details'}>
                     <CaretDownIcon className={cn('transition-transform', open && 'rotate-180')} />
                  </Button>
               </CollapsibleTrigger>
            </div>

            <CollapsibleContent className="border-t px-3 py-3">
               <OrderNotes order={order} layout="row" className="mb-3 text-foreground" />
               <div className="grid gap-4 md:grid-cols-[1.6fr_1fr]">
                  <table className="w-full text-sm text-foreground">
                     <tbody>
                        {order.positions.map((p) => (
                           <tr key={p.id}>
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
                              <td className="w-12 text-right tabular-nums">×{p.quantity}</td>
                              <td className="w-12 text-right text-muted-foreground tabular-nums">{p.tax}%</td>
                              <td className="w-24 text-right text-muted-foreground tabular-nums">{formatPln(lineNet(p))}</td>
                              <td className="w-24 text-right tabular-nums">{formatPln(lineGross(p))}</td>
                           </tr>
                        ))}
                     </tbody>
                  </table>
                  <div className="flex flex-col gap-3 text-foreground">
                     <DeliveryBlock order={order} />
                     <p className="text-xs text-muted-foreground">
                        Net {formatPln(totals.net)} · VAT {formatPln(totals.vat)}
                     </p>
                  </div>
               </div>
            </CollapsibleContent>
         </article>
      </Collapsible>
   );
}
