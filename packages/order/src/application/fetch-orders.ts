import type { FullOrder, Tx } from '@wae/types';
import { fullOrderSchema, orderSchema } from '@wae/types';
import * as v from 'valibot';
import { fullOrderRelations } from '../utils/full-order';

export const fetchOrdersFilterSchema = v.object({
   createdAtGte: v.optional(
      v.pipe(
         v.union([v.date(), v.string(), v.number()]),
         v.rawTransform(({ dataset, addIssue, NEVER }) => {
            const date = new Date(dataset.value);

            if (date.toString() === 'Invalid Date') {
               addIssue({
                  message: 'Invalid date format for createdAtGte field',
               });
               return NEVER;
            }

            return date;
         }),
         v.date(),
      ),
   ),
   status: v.optional(orderSchema.entries.status),
});

export type FetchOrdersFilterInput = v.InferInput<
   typeof fetchOrdersFilterSchema
>;
type FetchOrdersFilter = v.InferOutput<typeof fetchOrdersFilterSchema>;

export async function fetchOrders(
   tx: Tx,
   filter?: FetchOrdersFilter,
): Promise<Array<FullOrder>> {
   const orders = await tx.query.ordersTable.findMany({
      with: fullOrderRelations,
      where: {
         createdAt: {
            gte: filter?.createdAtGte ?? new Date(0),
         },
         ...(filter?.status && { status: filter?.status }),
      },
   });

   const validatedOrders = v.parse(v.array(fullOrderSchema), orders);

   return validatedOrders;
}
