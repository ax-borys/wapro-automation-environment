import { importFailuresTable, trackedOrdersTable } from '@wae/db';
import type { Channel, ChannelOrderFailure, Order } from '@wae/contract';
import type { Tx } from '@wae/db';
import { newId } from '@wae/lib';
import { and, eq, lt } from 'drizzle-orm';
import { settleOrder } from '../../services/settle-order';

/**
 * trackOrders finds an order by its date, so the row needs the latest one, even
 * when that version of the order couldn't be saved.
 */
export async function moveTrackedDate(
   tx: Tx,
   channelId: string,
   { externalId, sourceUpdatedAt }: ChannelOrderFailure,
): Promise<void> {
   await tx
      .update(trackedOrdersTable)
      .set({ sourceUpdatedAt })
      .where(
         and(
            eq(trackedOrdersTable.channelId, channelId),
            eq(trackedOrdersTable.externalId, externalId),
            lt(trackedOrdersTable.sourceUpdatedAt, sourceUpdatedAt),
         ),
      );
}

/**
 * Keeps an order that failed the checks on the failures list and in
 * tracked_orders. Its retry window restarts only when the failure is new,
 * was dismissed, or its window ran out: not on every failed fetch.
 */
export async function saveFailure(
   tx: Tx,
   channel: Pick<Channel, 'id' | 'retryWindow'>,
   failure: ChannelOrderFailure,
   stored: Order | undefined,
): Promise<void> {
   const { externalId, sourceUpdatedAt, reason } = failure;
   const isOwnFailure = and(
      eq(importFailuresTable.channelId, channel.id),
      eq(importFailuresTable.externalId, externalId),
   );
   const isOwnRow = and(
      eq(trackedOrdersTable.channelId, channel.id),
      eq(trackedOrdersTable.externalId, externalId),
   );

   const [existing] = await tx
      .select()
      .from(importFailuresTable)
      .where(isOwnFailure);
   const [tracked] = await tx
      .select()
      .from(trackedOrdersTable)
      .where(isOwnRow);

   // Pulls overlap, so they bring back what staff have already dismissed.
   if (existing?.dismissedAt && sourceUpdatedAt <= existing.dismissedAt) {
      return;
   }

   const now = new Date();
   const restarts = !existing || existing.dismissedAt !== null || !tracked;

   if (!existing) {
      await tx
         .insert(importFailuresTable)
         .values({ id: newId(), channelId: channel.id, externalId, reason });
   } else {
      await tx
         .update(importFailuresTable)
         .set({
            reason,
            ...(restarts && { dismissedAt: null, createdAt: now }),
         })
         .where(eq(importFailuresTable.id, existing.id));
   }

   if (stored) {
      // The rules turn the failure into the row's end date.
      await settleOrder(tx, stored.id);
   } else if (restarts) {
      const until = new Date(now.getTime() + channel.retryWindow * 1000);

      await tx
         .insert(trackedOrdersTable)
         .values({
            id: newId(),
            channelId: channel.id,
            externalId,
            sourceUpdatedAt,
            until,
         })
         .onConflictDoUpdate({
            target: [
               trackedOrdersTable.channelId,
               trackedOrdersTable.externalId,
            ],
            set: { sourceUpdatedAt, until },
         });
      return;
   }

   await moveTrackedDate(tx, channel.id, failure);
}

/** The order passed the checks: our copy is up to date again. */
export const clearFailure = (tx: Tx, channelId: string, externalId: string) =>
   tx
      .delete(importFailuresTable)
      .where(
         and(
            eq(importFailuresTable.channelId, channelId),
            eq(importFailuresTable.externalId, externalId),
         ),
      );

/** The same, for an order that isn't in WAE: it's no longer fetched either. */
export async function forgetFailure(
   tx: Tx,
   channelId: string,
   externalId: string,
): Promise<void> {
   await clearFailure(tx, channelId, externalId);
   await tx
      .delete(trackedOrdersTable)
      .where(
         and(
            eq(trackedOrdersTable.channelId, channelId),
            eq(trackedOrdersTable.externalId, externalId),
         ),
      );
}
