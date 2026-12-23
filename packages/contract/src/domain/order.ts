import { ordersTable } from '@wae/db/schemas';
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/valibot';
import * as v from 'valibot';
import { channelSchema } from './channel';
import { contactWithAddressSchema } from './contact';
import { fullFulfillmentSchema } from './fulfillment';
import { importFailureSchema } from './import-failure';
import { invoiceSchema } from './invoice';
import { moneySchema } from './money';
import { paymentSchema } from './payment';
import { fullPositionSchema } from './position';
import { receiptSchema } from './receipt';
import { refundSchema } from './refund';
import { fullShipmentSchema } from './shipment';
import { trackedOrderSchema } from './tracked-order';
import { idSchema } from './id';

export const orderSchema = createSelectSchema(ordersTable);
export const orderInputSchema = createInsertSchema(ordersTable, {
   id: idSchema,
   total: moneySchema,
});

export type Order = v.InferOutput<typeof orderSchema>;
export type OrderInput = v.InferInput<typeof orderInputSchema>;

/** An order with everything that belongs to it. */
export const fullOrderSchema = v.object({
   ...orderSchema.entries,
   channel: v.pick(channelSchema, ['id', 'type', 'name']),
   buyer: contactWithAddressSchema,
   positions: v.array(fullPositionSchema),
   payments: v.array(paymentSchema),
   fulfillment: v.nullable(fullFulfillmentSchema),
   receipt: v.nullable(receiptSchema),
   invoice: v.nullable(invoiceSchema),
   /** Our copy is outdated: the channel's last change couldn't be saved. */
   importFailure: v.nullable(importFailureSchema),
   /** Whether it's fetched again: ask isTracked() of @wae/kernel. */
   trackedOrder: v.nullable(trackedOrderSchema),
   shipments: v.array(fullShipmentSchema),
   refunds: v.array(refundSchema),
});

export type FullOrder = v.InferOutput<typeof fullOrderSchema>;
