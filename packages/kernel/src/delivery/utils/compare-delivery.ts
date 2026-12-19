import type { Delivery } from '@wae/types';
import type { CompareEntityKeys } from '../../factories/create-compare-entity';
import { createShallowCompareEntity } from '../../factories/create-compare-entity';

export const compareDelivery = createShallowCompareEntity([
   'pointId',
   'pointName',
   'pointDescription',
   'addressId',
] satisfies CompareEntityKeys<Delivery>);
