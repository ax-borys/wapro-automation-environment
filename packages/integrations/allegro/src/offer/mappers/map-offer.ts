import type * as v from 'valibot';
import type { rawOfferSchema } from '../offer';
import { originalImgSrcTos128b } from '../../utils/originalImgSrcTos128b';
import type { Offer } from '../types';

type RawOffer = v.InferOutput<typeof rawOfferSchema>;

export function mapOffer(offer: RawOffer): Offer {
   return {
      src: 'allegro',
      title: offer.name,
      imgSrc: originalImgSrcTos128b(offer.primaryImage.url),
      externalId: offer.id,
   };
}
