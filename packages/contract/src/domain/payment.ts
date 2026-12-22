import { paymentsTable } from '@wae/db/schemas';
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/valibot';
import type * as v from 'valibot';
import { moneySchema } from './money';
import { idSchema } from './id';

/** Money coming in. Money given back is a refund. */
export const paymentSchema = createSelectSchema(paymentsTable);
export const paymentInputSchema = createInsertSchema(paymentsTable, {
   id: idSchema,
   amount: moneySchema,
});

export type Payment = v.InferOutput<typeof paymentSchema>;
export type PaymentInput = v.InferInput<typeof paymentInputSchema>;
