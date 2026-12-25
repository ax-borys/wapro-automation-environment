import { errorOccured, invalidReference } from '../../error';
import type { User } from '../../store/store';
import { store } from '../../store/store';
import { sellerOf } from './seller-of';

/** An account, and the seller it's used for: its name can get another one. */
export type SellerAccount = {
   name: User['name'];
   allegroLogin: string;
};

export const otherSeller = ({ name }: Pick<SellerAccount, 'name'>) =>
   errorOccured(
      'UNPROCESSABLE',
      `The account "${name}" is connected to another Allegro seller now.`,
   );

/** The stored account. Fails when it isn't the seller's any more. */
export function userOf({ name, allegroLogin }: SellerAccount): User {
   const user = store.getState().getUserByName(name);

   if (!user) {
      throw invalidReference(`${name} does not exist`);
   }

   if (sellerOf(user) !== allegroLogin) {
      throw otherSeller({ name });
   }

   return user;
}

/**
 * The account once Allegro answered a request made for `before`. Fails when it
 * was replaced meanwhile, also by a new one of the same seller: the answer
 * isn't about that one. A new code alone, or new tokens alone, can come from
 * another request for the same account.
 */
export function userAfterAnswer(account: SellerAccount, before: User): User {
   const user = userOf(account);

   if (
      user.deviceCode?.value !== before.deviceCode?.value &&
      user.refreshToken !== before.refreshToken
   ) {
      throw errorOccured(
         'UNPROCESSABLE',
         `The account "${account.name}" was connected again while Allegro answered.`,
      );
   }

   return user;
}
