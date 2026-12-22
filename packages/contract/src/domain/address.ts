import { addressesTable } from '@wae/db/schemas';
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/valibot';
import type * as v from 'valibot';
import { idSchema } from './id';

export const addressSchema = createSelectSchema(addressesTable);
export const addressInputSchema = createInsertSchema(addressesTable, {
   id: idSchema,
});

export type Address = v.InferOutput<typeof addressSchema>;
export type AddressInput = v.InferInput<typeof addressInputSchema>;
