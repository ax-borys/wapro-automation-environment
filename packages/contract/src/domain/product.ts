import { productsTable } from '@wae/db/schemas';
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/valibot';
import * as v from 'valibot';
import { idSchema } from './id';

/** VAT rate in percent. */
const taxSchema = v.picklist([0, 8, 23]);

export const productSchema = createSelectSchema(productsTable, {
   tax: taxSchema,
});
export const productInputSchema = createInsertSchema(productsTable, {
   id: idSchema,
   tax: taxSchema,
});

export type Product = v.InferOutput<typeof productSchema>;
export type ProductInput = v.InferOutput<typeof productInputSchema>;
