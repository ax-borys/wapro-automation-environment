import { positionsTable } from '@wae/db';
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/valibot';
import * as v from 'valibot';
import { itemSchema } from './item';
import { moneySchema } from './money';
import { offerSchema } from './offer';
import { productSchema } from './product';

export const positionSchema = createSelectSchema(positionsTable);
export const positionInputSchema = createInsertSchema(positionsTable, {
   quantity: v.pipe(v.number(), v.integer(), v.minValue(1)),
   unitPrice: moneySchema,
});

export type Position = v.InferOutput<typeof positionSchema>;
export type PositionInput = v.InferInput<typeof positionInputSchema>;

/** A position with its offer and the products the offer is made of. */
export const fullPositionSchema = v.object({
   ...positionSchema.entries,
   offer: v.object({
      ...offerSchema.entries,
      items: v.array(
         v.object({ ...itemSchema.entries, product: productSchema }),
      ),
   }),
});

export type FullPosition = v.InferOutput<typeof fullPositionSchema>;
