import { paymentsTable } from '@wae/db';
import type { ChannelOrder, Tx } from '@wae/types';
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
      const now = new Date();
      // The channel doesn't say when these happened: use when we first saw them.
      const values = {
         ...payment,
         refundedAt:
            payment.refundedAmount > (existing?.refundedAmount ?? 0)
               ? now
               : (existing?.refundedAt ?? null),
         cancelledAt:
            payment.status === 'CANCELLED'
               ? (existing?.cancelledAt ?? now)
               : null,
      };

      if (existing) {
         await tx
            .update(paymentsTable)
            .set(values)
            .where(eq(paymentsTable.id, existing.id));
      } else {
         await tx.insert(paymentsTable).values({ ...values, orderId });
      }
   }
}
