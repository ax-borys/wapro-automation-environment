import { objectKeys } from '@wae/lib';
import { addressSchema } from '@wae/contract';
import * as v from 'valibot';

const compareAddressInputSchema = v.omit(addressSchema, ['id', 'clientTag']);

type CompareAddressInput = v.InferInput<typeof compareAddressInputSchema>;

export function compareAddresses(
   address1: CompareAddressInput,
   address2: CompareAddressInput,
): boolean {
   let similar = true;
   const validatedAddress1 = v.parse(compareAddressInputSchema, address1);
   const validatedAddress2 = v.parse(compareAddressInputSchema, address2);

   for (const key of objectKeys(validatedAddress1)) {
      if (validatedAddress1[key] !== validatedAddress2[key]) {
         similar = false;
      }
   }

   return similar;
}
