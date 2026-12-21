import { db } from '@wae/db';
import type { DateRangeFilter, FullOrder } from '@wae/types';
import { fullOrderSchema } from '@wae/types';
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
export async function getRecordedOrders({
   dateRange,
}: GetRecordedOrdersInput): Promise<Array<FullOrder>> {
   const createdAt: DateRangeFilter = {};

   if (dateRange?.from) {
      createdAt.gte = new Date(dateRange.from);
   }

   if (dateRange?.to) {
      createdAt.lte = new Date(dateRange.to);
   }

   const orders = await db.query.ordersTable.findMany({
      with: fullOrderRelations,
      where: { status: 'RECORDED', createdAt },
   });

   return v.parse(v.array(fullOrderSchema), orders);
}
