import type { User } from '../store/store';
import { store } from '../store/store';

/** Names of all Allegro accounts kept in the store. */
export function getUserNames(): User['name'][] {
   return store.getState().getUserNamesList();
}
