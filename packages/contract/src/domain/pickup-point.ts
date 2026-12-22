import { pickupPointsTable } from '@wae/db/schemas';
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/valibot';
import * as v from 'valibot';
import { addressSchema } from './address';
import { idSchema } from './id';

export const pickupPointSchema = createSelectSchema(pickupPointsTable);
export const pickupPointInputSchema = createInsertSchema(pickupPointsTable, {
   id: idSchema,
});

export type PickupPoint = v.InferOutput<typeof pickupPointSchema>;
export type PickupPointInput = v.InferInput<typeof pickupPointInputSchema>;

export const pickupPointWithAddressSchema = v.object({
   ...pickupPointSchema.entries,
   address: addressSchema,
});

export type PickupPointWithAddress = v.InferOutput<
   typeof pickupPointWithAddressSchema
>;
