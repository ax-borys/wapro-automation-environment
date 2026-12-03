import { Delivery } from '@wae/types';
import {
   CompareEntityKeys,
   createShallowCompareEntity,
} from '../../factories/create-compare-entity';

export const compareDelivery = createShallowCompareEntity([
   'pointId',
   'pointName',
   'pointDescription',
   'addressId',
] satisfies CompareEntityKeys<Delivery>);
