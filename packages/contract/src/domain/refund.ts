import { refundsTable } from '@wae/db/schemas';
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/valibot';
import type * as v from 'valibot';
import { countSchema } from './count';
import { idSchema } from './id';

/** Money given back. positionId null = compensation. */
export const refundSchema = createSelectSchema(refundsTable);
export const refundInputSchema = createInsertSchema(refundsTable, {
   id: idSchema,
   amount: countSchema,
});

export type Refund = v.InferOutput<typeof refundSchema>;
export type RefundInput = v.InferInput<typeof refundInputSchema>;
