import type { FullOrder } from '@wae/contract';
import type { Tx } from '@wae/db';
import { fullOrderSchema, orderSchema } from '@wae/contract';
import * as v from 'valibot';
import { fullOrderRelations } from '../utils/full-order';

export const fetchOrdersInputSchema = v.object({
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

export type FetchOrdersInput = v.InferInput<
   typeof fetchOrdersInputSchema
>;
type FetchOrdersFilter = v.InferOutput<typeof fetchOrdersInputSchema>;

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
