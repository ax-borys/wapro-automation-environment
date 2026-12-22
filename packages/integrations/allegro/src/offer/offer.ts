import * as v from 'valibot';

export const rawOfferSchema = v.object({
   id: v.string(),
   // An unfinished or old offer may have neither.
   name: v.nullish(v.string(), null),
   primaryImage: v.nullish(
      v.object({ url: v.nullish(v.string(), null) }),
      null,
   ),
});

export const apiResponseRawOffersSchema = v.object({
   offers: v.array(rawOfferSchema),
   count: v.number(),
   totalCount: v.number(),
});
