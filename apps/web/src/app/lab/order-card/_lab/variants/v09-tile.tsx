'use client';

import { MapPinIcon, UserIcon } from '@phosphor-icons/react';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';
import type { LabOrder } from '../demo-orders';
import {
   DocumentLabel,
   DocumentNumbers,
   LinkOfferButton,
   NumberPopoverButton,
   OrderLink,
   OrderMenu,
   NotesIndicator,
   PaymentLabel,
   PositionTitle,
   RecordButton,
   StatusChip,
   Thumb,
   formatDate,
   formatPln,
   getTotals,
   recipientName,
   useLabOrder,
} from '../shared';

/** A narrow tile for a grid view; scanning many orders at once. */
export function V09Tile({ order: initial }: { order: LabOrder }) {
   const lab = useLabOrder(initial);
   const { order, stage } = lab;
   const totals = getTotals(order);
   const { address, pointName } = order.delivery;

   return (
      <article
         className={cn(
            'flex flex-col gap-3 rounded-xl border bg-card p-4',
            (stage === 'recorded' || stage === 'cancelled') && 'opacity-70',
         )}
      >
         <header className="flex items-center gap-2">
            <Checkbox checked={lab.isSelected} onCheckedChange={lab.toggleSelected} />
            <OrderLink order={order} className="text-sm" />
            <span className="ml-auto">
               <OrderMenu lab={lab} />
            </span>
         </header>

         <div className="flex items-center justify-between gap-2">
            <StatusChip stage={stage} />
            <div className="flex items-center gap-2">
               <NotesIndicator order={order} />
               <DocumentLabel order={order} iconOnly />
               <PaymentLabel order={order} iconOnly />
            </div>
         </div>

         <div>
            <p className={cn('text-2xl font-semibold tabular-nums', stage === 'cancelled' && 'line-through')}>
               {formatPln(totals.gross)}
            </p>
            <p className="text-xs text-muted-foreground tabular-nums">net {formatPln(totals.net)}</p>
         </div>

         <ul className="flex flex-col gap-1.5">
            {order.positions.map((p) => (
               <li key={p.id} className="flex items-center gap-2 text-sm">
                  <Thumb position={p} className="size-6 rounded [&_svg]:size-3" />
                  <PositionTitle position={p} className="min-w-0 flex-1 truncate" />
                  {!p.linkedProducts.length ? (
                     <LinkOfferButton lab={lab} position={p} />
                  ) : (
                     <span className="text-xs text-muted-foreground tabular-nums">×{p.quantity}</span>
                  )}
               </li>
            ))}
         </ul>

         <div className="flex flex-col gap-1 border-t pt-3 text-xs text-muted-foreground">
            <p className="flex items-center gap-1.5 truncate">
               <UserIcon className="size-3.5 shrink-0" />
               <span className="truncate text-foreground">{recipientName(order)}</span>
               <span className="ml-auto shrink-0">{formatDate(order.preparedAt)}</span>
            </p>
            <p className="flex items-center gap-1.5" title={`${address.street}, ${address.postalCode} ${address.city}`}>
               <MapPinIcon className="size-3.5 shrink-0" />
               <span className="truncate">
                  {pointName ?? `${address.street}, ${address.city}`}
               </span>
               <span className="ml-auto shrink-0">
                  {order.packages} pkg
               </span>
            </p>
         </div>

         <DocumentNumbers order={order} className="text-xs" />

         <div className="mt-auto flex gap-2">
            {stage !== 'recorded' && stage !== 'cancelled' ? <NumberPopoverButton lab={lab} /> : null}
            <RecordButton lab={lab} className="flex-1" />
         </div>
      </article>
   );
}
