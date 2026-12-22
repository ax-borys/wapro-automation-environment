import { trackedOrdersTable } from '@wae/db/schemas';
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/valibot';
import type * as v from 'valibot';
import { idSchema } from './id';

export const trackedOrderSchema = createSelectSchema(trackedOrdersTable);
export const trackedOrderInputSchema = createInsertSchema(trackedOrdersTable, {
   id: idSchema,
});

export type TrackedOrder = v.InferOutput<typeof trackedOrderSchema>;
export type TrackedOrderInput = v.InferInput<typeof trackedOrderInputSchema>;
