import type { User } from '../../store/store';
import { store } from '../../store/store';
import { accountNotFound } from './get-accounts';

/**
 * Removes the account with its tokens and sync position. Allegro keeps the app
 * linked until the seller removes it on allegro.pl; connecting the same name again
 * starts syncing from the initial date (orders already stored are not duplicated).
 */
export type DisconnectedAccount = { name: User['name'] };

export function disconnectAccount(name: User['name']): DisconnectedAccount {
   const { getUserByName, removeUser } = store.getState();

   if (!getUserByName(name)) {
      throw accountNotFound(name);
   }

   removeUser(name);

   return { name };
}
