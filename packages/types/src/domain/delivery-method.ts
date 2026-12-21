import { deliveryMethodsTable } from '@wae/db';
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/valibot';
import type * as v from 'valibot';

export const deliveryMethodSchema = createSelectSchema(deliveryMethodsTable);
export const deliveryMethodInputSchema = createInsertSchema(
   deliveryMethodsTable,
);

export type DeliveryMethod = v.InferOutput<typeof deliveryMethodSchema>;
export type DeliveryMethodInput = v.InferInput<
   typeof deliveryMethodInputSchema
>;
