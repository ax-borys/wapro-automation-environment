import { itemsTable } from '@wae/db/schemas';
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/valibot';
import type * as v from 'valibot';
import { countSchema } from './count';

export const itemSchema = createSelectSchema(itemsTable);
export const itemInputSchema = createInsertSchema(itemsTable, {
   quantity: countSchema,
});

export type Item = v.InferOutput<typeof itemSchema>;
export type ItemInput = v.InferInput<typeof itemInputSchema>;
