import type { UpdateAndUnlinkItemsInput } from '@wae/offer';
import { itemSchema, offerSchema, productSchema } from '@wae/contract';
import * as v from 'valibot';
import { ask } from '@/lib/ask';
import { client } from '@/lib/client';

/** A WAPRO product an offer is made of. */
const linkedProductSchema = v.object({
   ...productSchema.entries,
   quantity: v.number(),
});

const offerWithItemsSchema = v.object({
   ...offerSchema.entries,
   items: v.array(linkedProductSchema),
});

export type LinkedProduct = v.InferOutput<typeof linkedProductSchema>;
export type OfferModel = v.InferOutput<typeof offerWithItemsSchema>;

export const fetchOffers = () =>
   ask(client.offer.$get(), v.array(offerWithItemsSchema));

/** Makes the given products the only ones of the offer. */
export const linkProducts = (json: UpdateAndUnlinkItemsInput) =>
   ask(client.offer.items.$put({ json }), v.array(itemSchema));
