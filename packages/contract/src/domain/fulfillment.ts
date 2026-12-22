import { fulfillmentsTable } from '@wae/db/schemas';
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/valibot';
import * as v from 'valibot';
import { contactWithAddressSchema } from './contact';
import { countSchema } from './count';
import { deliveryMethodSchema } from './delivery-method';
import { pickupPointWithAddressSchema } from './pickup-point';
import { idSchema } from './id';

export const fulfillmentSchema = createSelectSchema(fulfillmentsTable);
export const fulfillmentInputSchema = createInsertSchema(fulfillmentsTable, {
   id: idSchema,
   packages: v.optional(countSchema),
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
