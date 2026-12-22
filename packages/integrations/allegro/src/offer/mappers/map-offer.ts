import type * as v from 'valibot';
import type { rawOfferSchema } from '../offer';
import { originalImgSrcTos128b } from '../../utils/originalImgSrcTos128b';
import type { Offer } from '../types';

type RawOffer = v.InferOutput<typeof rawOfferSchema>;

/** null when the offer has no name or image: not enough to show or compare. */
export function mapOffer({ id, name, primaryImage }: RawOffer): Offer | null {
   if (!name || !primaryImage?.url) {
      return null;
   }

   return {
      title: name,
      imgSrc: originalImgSrcTos128b(primaryImage.url),
      externalId: id,
   };
}
