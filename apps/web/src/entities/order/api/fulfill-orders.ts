import { ApiError } from '@/entities/error';
import { client } from '@/lib/client';
import type { InferRequestType } from 'hono/client';

export type FulfillOrdersInput = InferRequestType<
   typeof client.order.fulfill.orders.$post
>['json'];

export async function fulfillOrders<T extends FulfillOrdersInput>(
   ordersDataInput: T,
) {
   const response = await client.order.fulfill.orders.$post({
      json: ordersDataInput,
   });

   if (!response.ok) {
      const { error } = await response.json();

      throw new ApiError(error);
   }

   const { data } = await response.json();

   return data;
}
