import { offersTable } from '@wae/db/schemas';
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/valibot';
import * as v from 'valibot';
import { idSchema } from './id';

export const offerSchema = v.object({
   ...createSelectSchema(offersTable).entries,
});

export const offerInputSchema = v.object({
   ...createInsertSchema(offersTable, {
   id: idSchema,
}).entries,
});

export type Offer = v.InferOutput<typeof offerSchema>;
export type OfferInput = v.InferInput<typeof offerInputSchema>;

/** An offer as a sales channel's adapter returns it. */
export const channelOfferSchema = v.object({
   externalId: v.pipe(v.string(), v.nonEmpty()),
   title: v.string(),
   /** null = none known, so the saved one stays. */
   imgSrc: v.nullable(v.string()),
});

export type ChannelOffer = v.InferOutput<typeof channelOfferSchema>;
