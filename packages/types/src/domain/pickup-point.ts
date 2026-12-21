import { pickupPointsTable } from '@wae/db';
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/valibot';
import * as v from 'valibot';
import { addressSchema } from './address';

export const pickupPointSchema = createSelectSchema(pickupPointsTable);
export const pickupPointInputSchema = createInsertSchema(pickupPointsTable);

export type PickupPoint = v.InferOutput<typeof pickupPointSchema>;
export type PickupPointInput = v.InferInput<typeof pickupPointInputSchema>;

export const pickupPointWithAddressSchema = v.object({
   ...pickupPointSchema.entries,
   address: addressSchema,
});

export type PickupPointWithAddress = v.InferOutput<
   typeof pickupPointWithAddressSchema
>;
