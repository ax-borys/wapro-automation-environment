import { receiptsTable } from '@wae/db';
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/valibot';
import type * as v from 'valibot';

export const receiptSchema = createSelectSchema(receiptsTable);
export const receiptInputSchema = createInsertSchema(receiptsTable);

export type Receipt = v.InferOutput<typeof receiptSchema>;
export type ReceiptInput = v.InferInput<typeof receiptInputSchema>;
