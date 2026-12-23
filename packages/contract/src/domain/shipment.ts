import {
   shipmentPositionsTable,
   shipmentsTable,
   trackingNumbersTable,
} from '@wae/db/schemas';
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/valibot';
import * as v from 'valibot';
import { idSchema } from './id';

export const shipmentSchema = createSelectSchema(shipmentsTable);
export const shipmentInputSchema = createInsertSchema(shipmentsTable, {
   id: idSchema,
});
export const shipmentPositionSchema = createSelectSchema(
   shipmentPositionsTable,
);
export const shipmentPositionInputSchema = createInsertSchema(
   shipmentPositionsTable,
   { id: idSchema },
);

export const trackingNumberSchema = createSelectSchema(trackingNumbersTable);
export const trackingNumberInputSchema = createInsertSchema(
   trackingNumbersTable,
   { id: idSchema, number: v.pipe(v.string(), v.nonEmpty()) },
);

export type Shipment = v.InferOutput<typeof shipmentSchema>;
export type ShipmentInput = v.InferInput<typeof shipmentInputSchema>;
export type TrackingNumber = v.InferOutput<typeof trackingNumberSchema>;
export type TrackingNumberInput = v.InferInput<
   typeof trackingNumberInputSchema
>;

/** A shipment with its tracking numbers and items: read them with itemsOf(). */
export const fullShipmentSchema = v.object({
   ...shipmentSchema.entries,
   trackingNumbers: v.array(trackingNumberSchema),
   items: v.array(shipmentPositionSchema),
});

export type FullShipment = v.InferOutput<typeof fullShipmentSchema>;
