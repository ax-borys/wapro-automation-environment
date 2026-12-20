'use client';

import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';
import type { LabOrder } from '../demo-orders';
import {
   DeliveryBlock,
   DocumentLabel,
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
   getTotals,
   lineGross,
   useLabOrder,
} from '../shared';

const rateLetter = new Map([
   [23, 'A'],
   [8, 'B'],
   [5, 'C'],
   [0, 'D'],
]);

/** The right half previews the document as it will land in WAPRO. */
export function V07ReceiptPreview({ order: initial }: { order: LabOrder }) {
   const lab = useLabOrder(initial);
   const { order, stage } = lab;
   const totals = getTotals(order);
   const invoice = order.documentType === 'INVOICE';
   const number = invoice ? order.invoiceNumber : order.fiscalNumber;

   return (
      <article
         className={cn(
            'grid gap-4 rounded-xl border bg-card p-4 md:grid-cols-[1fr_320px]',
            stage === 'cancelled' && 'opacity-60',
         )}
      >
         <div className="flex min-w-0 flex-col gap-4">
            <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
               <Checkbox
                  checked={lab.isSelected}
                  onCheckedChange={lab.toggleSelected}
               />
               <OrderLink order={order} />
               <StatusChip stage={stage} />
               <span className="ml-auto">
                  <OrderMenu lab={lab} />
               </span>
            </header>
            <OrderNotes order={order} />
            <div className="flex gap-4">
               <DocumentLabel order={order} />
               <PaymentLabel order={order} />
            </div>
            <ul className="flex flex-col gap-2">
               {order.positions.map((p) => (
                  <li key={p.id} className="flex items-center gap-3">
                     <Thumb position={p} />
                     <div className="min-w-0 flex-1">
                        <PositionTitle
                           position={p}
                           className="block truncate text-sm font-medium"
                        />
                        <LinkedState position={p} />
                     </div>
                     {!p.linkedProducts.length ? (
                        <LinkOfferButton lab={lab} position={p} />
                     ) : null}
                  </li>
               ))}
            </ul>
            <div className="mt-auto grid gap-3 sm:grid-cols-2">
               <RecipientBlock order={order} />
               <DeliveryBlock order={order} />
            </div>
         </div>

         <div className="flex flex-col gap-3">
            <div className="relative rounded-md border bg-background px-4 py-4 font-mono text-xs shadow-sm">
               <p className="text-center font-semibold tracking-widest">
                  {invoice ? 'FAKTURA VAT' : 'PARAGON FISKALNY'}
               </p>
               {invoice ? (
                  <p className="mt-1 truncate text-center text-muted-foreground">
                     {order.recipient.companyName}
                  </p>
               ) : null}
               <div className="my-3 border-t border-dashed" />
               <ul className="flex flex-col gap-1.5">
                  {order.positions.map((p) => (
                     <li key={p.id}>
                        <p className="truncate">{p.title}</p>
                        <p className="flex justify-between text-muted-foreground">
                           <span>
                              {p.quantity} ×{' '}
                              {formatPln(lineGross(p).divide(p.quantity))}
                           </span>
                           <span className="text-foreground">
                              {formatPln(lineGross(p))}{' '}
                              {rateLetter.get(p.tax) ?? '?'}
                           </span>
                        </p>
                     </li>
                  ))}
               </ul>
               <div className="my-3 border-t border-dashed" />
               {[...totals.byRate].map(([rate, vat]) => (
                  <p
                     key={rate}
                     className="flex justify-between text-muted-foreground"
                  >
                     <span>
                        PTU {rateLetter.get(rate) ?? '?'} {rate}%
                     </span>
                     <span>{formatPln(vat)}</span>
                  </p>
               ))}
               <p className="mt-2 flex justify-between text-sm font-semibold">
                  <span>SUMA PLN</span>
                  <span>{formatPln(totals.gross)}</span>
               </p>
               <div className="my-3 border-t border-dashed" />
               <p className="flex justify-between">
                  <span className="text-muted-foreground">
                     {invoice ? 'Nr faktury' : 'Nr fiskalny'}
                  </span>
                  <span
                     className={cn(
                        !number && 'text-amber-600 dark:text-amber-400',
                     )}
                  >
                     {number ?? '— missing —'}
                  </span>
               </p>
               {order.receiptNumber ? (
                  <p className="flex justify-between">
                     <span className="text-muted-foreground">
                        Dokument WAPRO
                     </span>
                     <span>{order.receiptNumber}</span>
                  </p>
               ) : null}
               {stage === 'recorded' ? (
                  <span className="absolute top-3 right-3 rotate-12 rounded border-2 border-green-600 px-1.5 text-[10px] font-bold text-green-700 dark:text-green-400">
                     RECORDED
                  </span>
               ) : null}
            </div>
            {stage !== 'recorded' && stage !== 'cancelled' ? (
               <NumberInput lab={lab} className="[&_input]:w-full" />
            ) : null}
            <RecordButton lab={lab} className="w-full" />
         </div>
      </article>
   );
}
