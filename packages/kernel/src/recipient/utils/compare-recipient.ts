import type { RecipientInput } from '@wae/types';
import type { CompareEntityKeys } from '../../factories/create-compare-entity';
import { createShallowCompareEntity } from '../../factories/create-compare-entity';

export const compareRecipient = createShallowCompareEntity([
   'addressId',
   'companyName',
   'email',
   'firstName',
   'lastName',
   'phoneNumber',
] satisfies CompareEntityKeys<RecipientInput>);
