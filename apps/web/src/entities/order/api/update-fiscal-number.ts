import { ApiError } from '@/entities/error';
import { client } from '@/lib/client';
import type { InferRequestType } from 'hono/client';

export type UpdateFiscalNumberInput = InferRequestType<
   (typeof client.receipt)['fiscal-number']['$put']
>;

export async function updateFiscalNumber(
   input: UpdateFiscalNumberInput['json'],
) {
   const response = await client.receipt['fiscal-number'].$put({ json: input });

   if (!response.ok) {
      const error = await response.json();
      throw new ApiError(error.error);
   }

   const result = await response.json();
   return result.data;
}
