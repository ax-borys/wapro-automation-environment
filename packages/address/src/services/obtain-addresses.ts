import { addressesTable } from '@wae/db';
import type { Tx } from '@wae/types';
import { addressInputSchema, addressSchema } from '@wae/types';
import { eq } from 'drizzle-orm';
import * as v from 'valibot';
import { compareAddresses } from '../utils/compare-addresses';
import { createObtainEntities } from '@wae/kernel';

const addAddressesInputSchema = v.omit(addressInputSchema, ['id']);
const addAddressReturnSchema = addressSchema;

type AddressInput = v.InferOutput<typeof addAddressesInputSchema>;
type AddressReturn = v.InferOutput<typeof addAddressReturnSchema>;

export async function obtainAddresses(
   tx: Tx,
   inputAddresses: Array<AddressInput>,
): Promise<Array<AddressReturn>> {
   const obtainEntities = createObtainEntities({
      table: addressesTable,
      schema: addAddressesInputSchema,
      returnSchema: addAddressReturnSchema,
      equal: (table, address) => [
         eq(table.city, address.city),
         eq(table.street, address.street),
         eq(table.postalCode, address.postalCode),
         eq(table.countryCode, address.countryCode),
      ],

      compare: (address1, address2) => compareAddresses(address1, address2),
      transform: (address, addressInput) => ({
         ...address,
         clientTag: addressInput.clientTag ?? null,
      }),
   });

   const addresses = await obtainEntities(tx, inputAddresses);

   return addresses;
}
