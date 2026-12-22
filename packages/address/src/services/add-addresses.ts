import { addressesTable } from '@wae/db';
import type { Tx } from '@wae/db';
import { addressInputSchema, addressSchema } from '@wae/contract';
import * as v from 'valibot';

const addAddressesInputSchema = v.omit(addressInputSchema, ['id']);
const addAddressReturnSchema = addressSchema;

type AddressInput = v.InferOutput<typeof addAddressesInputSchema>;
type AddressReturn = v.InferOutput<typeof addAddressReturnSchema>;

export async function addAddresses(
   tx: Tx,
   inputAddresses: Array<AddressInput>,
): Promise<Array<AddressReturn>> {
   if (!inputAddresses.length) {
      return [];
   }

   const addresses = await tx
      .insert(addressesTable)
      .values(inputAddresses)
      .returning();

   return addresses;
}
