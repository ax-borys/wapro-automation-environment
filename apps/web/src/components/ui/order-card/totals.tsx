import { formatGrosze } from '@wae/lib';
import type { OrderModel } from '@/entities/order';
import { getOrderTotals } from '@/entities/order';

/** null = not known while something isn't linked to a product. */
const taxAmount = (value: number | null) =>
   value === null ? (
      <span title="Unknown until everything is linked">—</span>
   ) : (
      formatGrosze(value)
   );

/** Amounts in grosze. */
export function OrderCardTotals({ order }: { order: OrderModel['original'] }) {
   const { net, vat, gross } = getOrderTotals(order);
   const refunded = order.refunds.reduce((sum, r) => sum + r.amount, 0);

   return (
      <dl className="grid grid-cols-2 gap-y-1 text-sm">
         <dt className="text-muted-foreground">Net</dt>
         <dd className="text-right tabular-nums">{taxAmount(net)}</dd>
         <dt className="text-muted-foreground">VAT</dt>
         <dd className="text-right tabular-nums">{taxAmount(vat)}</dd>
         <dt className="font-medium">Gross</dt>
         <dd className="text-right text-lg font-semibold tabular-nums">
            {formatGrosze(gross)}
         </dd>
         {refunded ? (
            <>
               <dt className="text-muted-foreground">Refunded</dt>
               <dd className="text-right tabular-nums">
                  {formatGrosze(-refunded)}
               </dd>
            </>
         ) : null}
      </dl>
   );
}
