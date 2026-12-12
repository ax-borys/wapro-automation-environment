import { ApiError } from '@/entities/error';
import { client } from '@/lib/client';

export async function fetchAllProducts() {
   const response = await client.product.$get();

   if (!response.ok) {
      const result = await response.json();
      throw new ApiError(result.error);
   }

   const result = await response.json();
   return result.data;
}
