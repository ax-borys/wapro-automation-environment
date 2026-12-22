import { paymentsTable } from '@wae/db';
import type { ChannelOrder } from '@wae/contract';
import type { Tx } from '@wae/db';
import { newId } from '@wae/lib';
import { eq } from 'drizzle-orm';

/** Copies the payments. One the channel stops sending is kept as it was. */
export async function savePayments(
   tx: Tx,
   orderId: string,
   payments: ChannelOrder['payments'],
): Promise<void> {
   const stored = await tx
      .select()
      .from(paymentsTable)
      .where(eq(paymentsTable.orderId, orderId));
   const storedByExternalId = new Map(stored.map((p) => [p.externalId, p]));

   for (const payment of payments) {
      const existing = storedByExternalId.get(payment.externalId);
      // The channel doesn't say when it was cancelled: use when we saw it.
      const values = {
         ...payment,
         cancelledAt:
            payment.status === 'CANCELLED'
               ? (existing?.cancelledAt ?? new Date())
               : null,
      };

      if (existing) {
         await tx
            .update(paymentsTable)
            .set(values)
            .where(eq(paymentsTable.id, existing.id));
      } else {
         await tx
            .insert(paymentsTable)
            .values({ ...values, id: newId(), orderId });
      }
   }
}
