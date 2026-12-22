import { contactsTable } from '@wae/db/schemas';
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/valibot';
import * as v from 'valibot';
import { addressSchema } from './address';
import { idSchema } from './id';

export const contactSchema = createSelectSchema(contactsTable);
export const contactInputSchema = createInsertSchema(contactsTable, {
   id: idSchema,
});

export type Contact = v.InferOutput<typeof contactSchema>;
export type ContactInput = v.InferInput<typeof contactInputSchema>;

export const contactWithAddressSchema = v.object({
   ...contactSchema.entries,
   address: v.nullable(addressSchema),
});

export type ContactWithAddress = v.InferOutput<typeof contactWithAddressSchema>;
