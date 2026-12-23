import { importFailuresTable, trackedOrdersTable } from '@wae/db';
import type { Channel, ChannelOrderFailure, Order } from '@wae/contract';
import type { Tx } from '@wae/db';
import { newId } from '@wae/lib';
import { and, eq, lt } from 'drizzle-orm';
import { dismissExpired } from '../../services/dismiss';
import { settleOrder } from '../../services/settle-order';

/**
 * trackOrders finds an order by its date, so the row needs the latest one, even
 * when that version of the order couldn't be saved.
 */
async function moveTrackedDate(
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
 * tracked_orders. Its time until it's dismissed starts when the failure is
 * new or was dismissed before: not on every failed fetch.
 */
export async function saveFailure(
   tx: Tx,
   channel: Pick<Channel, 'id' | 'retryWindow'>,
   failure: ChannelOrderFailure,
   stored: Order | undefined,
): Promise<void> {
   const { externalId, sourceUpdatedAt, reason } = failure;
   const [existing] = await tx
      .select()
      .from(importFailuresTable)
      .where(
         and(
            eq(importFailuresTable.channelId, channel.id),
            eq(importFailuresTable.externalId, externalId),
         ),
      );

   // Pulls overlap, so they bring back what is already dismissed.
   if (existing?.dismissedAt && sourceUpdatedAt <= existing.dismissedAt) {
      await moveTrackedDate(tx, channel.id, failure);
      return;
   }

   const now = new Date();

   if (!existing) {
      await tx
         .insert(importFailuresTable)
         .values({
            id: newId(),
            channelId: channel.id,
            externalId,
            reason,
            // The same "now" as below: a window of 0 is over at once.
            createdAt: now,
         });
   } else {
      await tx
         .update(importFailuresTable)
         .set({
            reason,
            ...(existing.dismissedAt && { dismissedAt: null, createdAt: now }),
         })
         .where(eq(importFailuresTable.id, existing.id));
   }

   if (stored) {
      await settleOrder(tx, stored.id);
   } else {
      // Fetched until it passes the checks or is dismissed.
      await tx
         .insert(trackedOrdersTable)
         .values({
            id: newId(),
            channelId: channel.id,
            externalId,
            sourceUpdatedAt,
         })
         .onConflictDoUpdate({
            target: [
               trackedOrdersTable.channelId,
               trackedOrdersTable.externalId,
            ],
            set: { until: null },
         });
      await dismissExpired(tx, channel, now);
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
