import type { Tx } from '@wae/db';
import type { DateRangeFilter } from '@wae/lib';
import type { FullOrder } from '@wae/contract';
import { fullOrderSchema } from '@wae/contract';
import * as v from 'valibot';
import { fullOrderRelations } from '../utils/full-order';

export const getRecordedOrdersInputSchema = v.object({
   dateRange: v.nullish(
      v.object({
         from: v.nullish(v.pipe(v.string(), v.isoTimestamp())),
         to: v.nullish(v.pipe(v.string(), v.isoTimestamp())),
      }),
   ),
});

type GetRecordedOrdersInput = v.InferOutput<
   typeof getRecordedOrdersInputSchema
>;

/** Recorded orders that were saved within the date range. */
export async function getRecordedOrders(
   tx: Tx,
   { dateRange }: GetRecordedOrdersInput,
): Promise<Array<FullOrder>> {
   const createdAt: DateRangeFilter = {};

   if (dateRange?.from) {
      createdAt.gte = new Date(dateRange.from);
   }

   if (dateRange?.to) {
      createdAt.lte = new Date(dateRange.to);
   }

   const orders = await tx.query.ordersTable.findMany({
      with: fullOrderRelations,
      where: { status: 'RECORDED', createdAt },
   });

   return v.parse(v.array(fullOrderSchema), orders);
}
