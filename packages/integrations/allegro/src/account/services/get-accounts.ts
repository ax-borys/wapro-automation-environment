import { AppError } from '@wae/error';
import type { User } from '../../store/store';
import { store } from '../../store/store';
import { mapAccount } from '../map-account';
import type { AllegroAccount } from '../types';

export function getAccounts(): Array<AllegroAccount> {
   const { getUserNamesList, getUserByName } = store.getState();

   return getUserNamesList()
      .flatMap((name) => {
         const user = getUserByName(name);
         return user ? [mapAccount(user)] : [];
      })
      .sort((a, b) => a.name.localeCompare(b.name));
}

export function getAccount(name: User['name']): AllegroAccount {
   const user = store.getState().getUserByName(name);

   if (!user) {
      throw accountNotFound(name);
   }

   return mapAccount(user);
}

export const accountNotFound = (name: string) =>
   new AppError('NOT_FOUND', `There is no Allegro account named "${name}".`);
