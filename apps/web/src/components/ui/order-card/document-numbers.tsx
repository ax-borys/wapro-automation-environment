import type { OrderModel } from '@/entities/order';
import { CopyValue } from '../copy-value';

/** Numbers WAPRO returned for the recorded document. */
export function OrderCardDocumentNumbers({ order }: { order: OrderModel['original'] }) {
   const numbers = [
      ['Fiscal', order.receipt?.fiscalNumber],
      ['Receipt', order.receipt?.number],
      ['Invoice', order.invoice?.number],
   ].filter((entry): entry is [string, string] => Boolean(entry[1]));

   return numbers.length ? (
      <div className="flex flex-col items-start gap-1">
         {numbers.map(([label, value]) => (
            <CopyValue key={label} label={label} value={value} />
         ))}
      </div>
   ) : null;
}
