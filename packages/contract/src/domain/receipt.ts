import { receiptsTable } from '@wae/db/schemas';
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/valibot';
import type * as v from 'valibot';
import { idSchema } from './id';

export const receiptSchema = createSelectSchema(receiptsTable);
export const receiptInputSchema = createInsertSchema(receiptsTable, {
   id: idSchema,
});

export type Receipt = v.InferOutput<typeof receiptSchema>;
export type ReceiptInput = v.InferInput<typeof receiptInputSchema>;
