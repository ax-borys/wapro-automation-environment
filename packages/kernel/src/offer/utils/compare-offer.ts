import type { Offer } from '@wae/types';
import type { CompareEntityKeys } from '../../factories/create-compare-entity';
import { createShallowCompareEntity } from '../../factories/create-compare-entity';

export const compareOffer = createShallowCompareEntity([
   'title',
   'imgSrc',
] satisfies CompareEntityKeys<Offer>);
