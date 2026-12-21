import { fulfillmentsTable } from '@wae/db';
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/valibot';
import * as v from 'valibot';
import { contactWithAddressSchema } from './contact';
import { deliveryMethodSchema } from './delivery-method';
import { pickupPointWithAddressSchema } from './pickup-point';

export const fulfillmentSchema = createSelectSchema(fulfillmentsTable);
export const fulfillmentInputSchema = createInsertSchema(fulfillmentsTable, {
   packages: v.optional(v.pipe(v.number(), v.integer(), v.minValue(1))),
});

export type Fulfillment = v.InferOutput<typeof fulfillmentSchema>;
export type FulfillmentInput = v.InferInput<typeof fulfillmentInputSchema>;

/** A fulfillment with everything it points to. */
export const fullFulfillmentSchema = v.object({
   ...fulfillmentSchema.entries,
   recipient: contactWithAddressSchema,
   deliveryMethod: deliveryMethodSchema,
   pickupPoint: v.nullable(pickupPointWithAddressSchema),
});

export type FullFulfillment = v.InferOutput<typeof fullFulfillmentSchema>;
