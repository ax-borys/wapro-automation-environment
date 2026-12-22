import { ordersTable, positionsTable } from '@wae/db';
import type { Tx } from '@wae/db';
import { orderTotalOf } from '@wae/kernel';
import { eq } from 'drizzle-orm';

/** Only before recording: the total is frozen after that. */
export async function saveOrderTotal(tx: Tx, orderId: string): Promise<void> {
   const positions = await tx
      .select()
      .from(positionsTable)
      .where(eq(positionsTable.orderId, orderId));

   await tx
      .update(ordersTable)
      .set({ total: orderTotalOf(positions) })
      .where(eq(ordersTable.id, orderId));
}
