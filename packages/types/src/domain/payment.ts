import { paymentsTable } from '@wae/db';
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/valibot';
import * as v from 'valibot';
import { moneySchema } from './money';

export const paymentSchema = createSelectSchema(paymentsTable);
export const paymentInputSchema = createInsertSchema(paymentsTable, {
   amount: moneySchema,
   refundedAmount: v.optional(moneySchema),
});

export type Payment = v.InferOutput<typeof paymentSchema>;
export type PaymentInput = v.InferInput<typeof paymentInputSchema>;
