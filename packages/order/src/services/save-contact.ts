import { contactsTable } from '@wae/db';
import type { Contact } from '@wae/contract';
import type { Tx } from '@wae/db';
import { newId } from '@wae/lib';
import { eq } from 'drizzle-orm';
import type { AddressDetails } from './save-address';
import { createAddress, deleteAddress, updateAddress } from './save-address';

type ContactFields = Pick<
   Contact,
   'firstName' | 'lastName' | 'companyName' | 'email' | 'phoneNumber'
>;

export type ContactDetails = ContactFields & {
   address: AddressDetails | null;
};

const contactValues = (contact: ContactDetails): ContactFields => ({
   firstName: contact.firstName,
   lastName: contact.lastName,
   companyName: contact.companyName,
   email: contact.email,
   phoneNumber: contact.phoneNumber,
});

export async function createContact(
   tx: Tx,
   contact: ContactDetails,
): Promise<string> {
   const [{ id }] = await tx
      .insert(contactsTable)
      .values({
         id: newId(),
         ...contactValues(contact),
         addressId: contact.address && (await createAddress(tx, contact.address)),
      })
      .returning({ id: contactsTable.id });

   return id;
}

/** Changes the contact in place: it belongs to one order only. */
export async function updateContact(
   tx: Tx,
   id: string,
   contact: ContactDetails,
): Promise<void> {
   const [stored] = await tx
      .select({ addressId: contactsTable.addressId })
      .from(contactsTable)
      .where(eq(contactsTable.id, id));

   let addressId = stored.addressId;

   if (contact.address && addressId) {
      await updateAddress(tx, addressId, contact.address);
   } else {
      addressId = contact.address && (await createAddress(tx, contact.address));
   }

   await tx
      .update(contactsTable)
      .set({ ...contactValues(contact), addressId })
      .where(eq(contactsTable.id, id));

   // The contact has no address any more.
   if (stored.addressId && !addressId) {
      await deleteAddress(tx, stored.addressId);
   }
}
