import { importFailuresTable } from '@wae/db/schemas';
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/valibot';
import type * as v from 'valibot';
import { idSchema } from './id';

export const importFailureSchema = createSelectSchema(importFailuresTable);
export const importFailureInputSchema = createInsertSchema(
   importFailuresTable,
   { id: idSchema },
);

export type ImportFailure = v.InferOutput<typeof importFailureSchema>;
export type ImportFailureInput = v.InferInput<typeof importFailureInputSchema>;
