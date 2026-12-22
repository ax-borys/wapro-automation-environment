import { createCursor } from '@wae/allegro';
import type { SyncCursor } from '@wae/allegro';
import type { FullOrder } from '@wae/contract';

/**
 * Moves the cursor back to the oldest of the given pending orders, so the next
 * pull fetches all of them again. Needed because Allegro doesn't change
 * `updatedAt` when the seller edits a note. `preparedAt` is the `updatedAt` the
 * order was saved with, so it's never later than the current one.
 */
export function holdCursorAtPendingOrders(
   cursor: SyncCursor,
   pendingOrders: Array<Pick<FullOrder, 'preparedAt'>>,
): SyncCursor {
   return createCursor(
      new Date(
         Math.min(
            cursor.lastSyncUpdatedAt.getTime(),
            ...pendingOrders.map((order) => order.preparedAt.getTime()),
         ),
      ),
   );
}
