import { parseSyncCursor, serializeSyncCursor, SyncCursor } from '../core';
import { invalidReference } from '../error';
import { store, SyncCursors, User } from '../store/store';

export function saveCursor(
   userName: User['name'],
   name: keyof SyncCursors,
   cursor: SyncCursor,
) {
   const { setCursor } = store.getState();

   setCursor(userName, name, serializeSyncCursor(cursor));
}

export function fetchCursor(
   userName: User['name'],
   name: keyof SyncCursors,
): SyncCursor {
   const { getUserByName } = store.getState();

   const user = getUserByName(userName);

   if (!user) {
      throw invalidReference(`${userName} does not exist`);
   }

   return parseSyncCursor(user.cursors[name]);
}
