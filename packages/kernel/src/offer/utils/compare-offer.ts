import { Offer } from '@wae/types';
import {
   CompareEntityKeys,
   createShallowCompareEntity,
} from '../../factories/create-compare-entity';

export const compareOffer = createShallowCompareEntity([
   'title',
   'imgSrc',
] satisfies CompareEntityKeys<Offer>);
