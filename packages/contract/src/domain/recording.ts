import * as v from 'valibot';
import { idSchema } from './id';
import { orderSchema } from './order';

/**
 * What a receipt or an invoice follows from, as staff saw it when they
 * recorded the order. Make it with recordingCopyOf() of @wae/kernel.
 */
export const recordingCopySchema = v.object({
   orderId: idSchema,
   documentType: orderSchema.entries.requiredDocumentType,
   paymentType: orderSchema.entries.paymentType,
   total: v.number(),
   positions: v.array(
      v.object({
         positionId: idSchema,
         title: v.string(),
         /** Without the removed ones. */
         quantity: v.number(),
         unitPrice: v.number(),
         products: v.array(
            v.object({ productId: idSchema, quantity: v.number() }),
         ),
      }),
   ),
});

export type RecordingCopy = v.InferOutput<typeof recordingCopySchema>;
