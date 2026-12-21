import { sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { id, timestamps } from './columns';

export const addressesTable = sqliteTable('addresses', {
   id: id(),
   street: text().notNull(),
   postalCode: text('postal_code').notNull(),
   city: text().notNull(),
   countryCode: text('country_code').notNull(),
});

/**
 * A buyer or recipient as given for one order. Never shared between orders, so
 * changing one order can't change another.
 */
export const contactsTable = sqliteTable('contacts', {
   id: id(),
   firstName: text('first_name'),
   lastName: text('last_name'),
   companyName: text('company_name'),
   email: text(),
   phoneNumber: text('phone_number'),
   /** null = the channel sent none. */
   addressId: text('address_id').references(() => addressesTable.id),
   ...timestamps(),
});
