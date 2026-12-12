import { ApiError } from '@/entities/error';
import { client } from '@/lib/client';
import type { InferRequestType } from 'hono/client';

type Input = InferRequestType<
   (typeof client.order)['required-document-type']['$put']
>['json'];

export async function changeRequiredDocumentType(input: Input) {
   console.log('Input: ', input);
   const response = await client.order['required-document-type']['$put']({
      json: input,
   });

   if (!response.ok) {
      const { error } = await response.json();

      throw new ApiError(error);
   }

   const { data } = await response.json();

   return data;
}
