import type { SyncCursor } from '../core';
import { parseSyncCursor, serializeSyncCursor } from '../core';
import { invalidReference } from '../error';
import type { SyncCursors, User } from '../store/store';
import { store } from '../store/store';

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
