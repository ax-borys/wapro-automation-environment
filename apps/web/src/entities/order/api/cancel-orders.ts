import { ApiError } from '@/entities/error';
import { client } from '@/lib/client';
import type { InferRequestType } from 'hono/client';

export type CancelOrdersInput = InferRequestType<
   typeof client.order.orders.cancel.$post
>['json'];

export async function cancelOrders(ordersDataInput: CancelOrdersInput) {
   const response = await client.order.orders.cancel.$post({
      json: ordersDataInput,
   });

   if (!response.ok) {
      const { error } = await response.json();

      throw new ApiError(error);
   }

   const { data } = await response.json();

   return data;
}
