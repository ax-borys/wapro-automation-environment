import { refundsTable, returnsTable } from '@wae/db/schemas';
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

/** Items that came back. */
export const returnSchema = createSelectSchema(returnsTable);
export const returnInputSchema = createInsertSchema(returnsTable, {
   id: idSchema,
   quantity: countSchema,
});

export type Refund = v.InferOutput<typeof refundSchema>;
export type RefundInput = v.InferInput<typeof refundInputSchema>;
export type Return = v.InferOutput<typeof returnSchema>;
export type ReturnInput = v.InferInput<typeof returnInputSchema>;
