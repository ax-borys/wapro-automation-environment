import type { OfferInput } from '@wae/types';

export type Offer = Pick<OfferInput, 'src' | 'title' | 'imgSrc' | 'externalId'>;
