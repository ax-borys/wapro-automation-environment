import { RecipientInput } from '@wae/types';
import { createShallowCompareEntity } from '../factories/create-compare-entity';

export const compareRecipient = createShallowCompareEntity([
   'addressId',
   'companyName',
   'email',
   'firstName',
   'lastName',
   'phoneNumber',
] satisfies (keyof RecipientInput)[]);
