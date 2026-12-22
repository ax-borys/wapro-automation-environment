import { deliveryMethodsTable } from '@wae/db/schemas';
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/valibot';
import type * as v from 'valibot';
import { idSchema } from './id';

export const deliveryMethodSchema = createSelectSchema(deliveryMethodsTable);
export const deliveryMethodInputSchema = createInsertSchema(
   deliveryMethodsTable,
   { id: idSchema },
);

export type DeliveryMethod = v.InferOutput<typeof deliveryMethodSchema>;
export type DeliveryMethodInput = v.InferInput<
   typeof deliveryMethodInputSchema
>;
