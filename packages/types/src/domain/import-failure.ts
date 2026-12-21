import { importFailuresTable } from '@wae/db';
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/valibot';
import type * as v from 'valibot';

export const importFailureSchema = createSelectSchema(importFailuresTable);
export const importFailureInputSchema = createInsertSchema(importFailuresTable);

export type ImportFailure = v.InferOutput<typeof importFailureSchema>;
export type ImportFailureInput = v.InferInput<typeof importFailureInputSchema>;
