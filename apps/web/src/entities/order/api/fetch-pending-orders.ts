import { ApiError } from '@/entities/error';
import { client } from '@/lib/client';

export async function fetchPendingOrders() {
   const response = await client.order.orders.pending.$get();

   if (!response.ok) {
      const { error } = await response.json();
      throw new ApiError(error);
   }

   const { data: orders } = await response.json();

   return orders;
}
