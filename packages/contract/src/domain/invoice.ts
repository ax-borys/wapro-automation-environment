import { invoicesTable } from '@wae/db/schemas';
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/valibot';
import type * as v from 'valibot';
import { idSchema } from './id';

export const invoiceSchema = createSelectSchema(invoicesTable);
export const invoiceInputSchema = createInsertSchema(invoicesTable, {
   id: idSchema,
});

export type Invoice = v.InferOutput<typeof invoiceSchema>;
export type InvoiceInput = v.InferInput<typeof invoiceInputSchema>;
