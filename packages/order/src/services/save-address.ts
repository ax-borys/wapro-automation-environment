import { addressesTable } from '@wae/db';
import type { Address } from '@wae/contract';
import type { Tx } from '@wae/db';
import { newId } from '@wae/lib';
import { eq } from 'drizzle-orm';

export type AddressDetails = Omit<Address, 'id'>;

// Picked one by one, so that passing a whole row can't change the id.
const addressValues = (address: AddressDetails): AddressDetails => ({
   street: address.street,
   postalCode: address.postalCode,
   city: address.city,
   countryCode: address.countryCode,
});

export async function createAddress(
   tx: Tx,
   address: AddressDetails,
): Promise<string> {
   const [{ id }] = await tx
      .insert(addressesTable)
      .values({ id: newId(), ...addressValues(address) })
      .returning({ id: addressesTable.id });

   return id;
}

/** Changes the address in place: it belongs to one contact or pickup point. */
export async function updateAddress(
   tx: Tx,
   id: string,
   address: AddressDetails,
): Promise<void> {
   await tx
      .update(addressesTable)
      .set(addressValues(address))
      .where(eq(addressesTable.id, id));
}

/** Call it once nothing points to the address any more. */
export async function deleteAddress(tx: Tx, id: string): Promise<void> {
   await tx.delete(addressesTable).where(eq(addressesTable.id, id));
}
