import { fulfillmentsTable } from '@wae/db';
import type { Tx } from '@wae/db';
import { inArray } from 'drizzle-orm';

/**
 * Remembers that the orders' channels have to be told what staff changed. In
 * the same transaction as the change, so neither is ever saved alone. The
 * API's next push sends it (ordersToPush), also after a restart.
 */
export async function requestPush(
   tx: Tx,
   orderIds: Array<string>,
): Promise<void> {
   await tx
      .update(fulfillmentsTable)
      .set({ pushNeededAt: new Date() })
      .where(inArray(fulfillmentsTable.orderId, orderIds));
}
