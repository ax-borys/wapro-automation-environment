import { positionsTable } from '@wae/db/schemas';
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/valibot';
import * as v from 'valibot';
import { countSchema } from './count';
import { deliveryMethodSchema } from './delivery-method';
import { itemSchema } from './item';
import { moneySchema } from './money';
import { offerSchema } from './offer';
import { productSchema } from './product';
import { returnSchema } from './refund';
import { idSchema } from './id';

export const positionSchema = createSelectSchema(positionsTable);
export const positionInputSchema = createInsertSchema(positionsTable, {
   id: idSchema,
   quantity: countSchema,
   unitPrice: moneySchema,
   removedQuantity: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0))),
});

export type Position = v.InferOutput<typeof positionSchema>;
export type PositionInput = v.InferInput<typeof positionInputSchema>;

/**
 * A position with what it points to: a PRODUCT has its offer and the offer's
 * products, a DELIVERY its delivery method. Also the items that came back.
 */
export const fullPositionSchema = v.object({
   ...positionSchema.entries,
   offer: v.nullable(
      v.object({
         ...offerSchema.entries,
         items: v.array(
            v.object({ ...itemSchema.entries, product: productSchema }),
         ),
      }),
   ),
   deliveryMethod: v.nullable(
      v.object({
         ...deliveryMethodSchema.entries,
         /** null = not mapped yet. */
         product: v.nullable(productSchema),
      }),
   ),
   /** Items of this position that came back. */
   returns: v.array(returnSchema),
});

export type FullPosition = v.InferOutput<typeof fullPositionSchema>;
