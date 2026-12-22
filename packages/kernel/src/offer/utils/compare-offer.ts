import type { Offer } from '@wae/contract';
import type { CompareEntityKeys } from '@wae/lib';
import { createShallowCompareEntity } from '@wae/lib';

export const compareOffer = createShallowCompareEntity([
   'title',
   'imgSrc',
] satisfies CompareEntityKeys<Offer>);
