import { importFailuresTable, ordersTable, trackedOrdersTable } from '@wae/db';
import type { Channel, ImportFailure } from '@wae/contract';
import type { Tx } from '@wae/db';
import { dismissalOf, isOver } from '@wae/kernel';
import { and, eq, isNull } from 'drizzle-orm';
import { settleOrder } from './settle-order';

/**
 * Takes a failure off the list. An order that isn't in WAE is no longer
 * fetched; a saved one is tracked as usual, but only its shipping counts.
 */
export async function dismiss(
   tx: Tx,
   failure: ImportFailure,
   now: Date,
): Promise<void> {
   const { channelId, externalId } = failure;

   await tx
      .update(importFailuresTable)
      .set({ dismissedAt: now })
      .where(eq(importFailuresTable.id, failure.id));

   const [order] = await tx
      .select({ id: ordersTable.id })
      .from(ordersTable)
      .where(
         and(
            eq(ordersTable.channelId, channelId),
            eq(ordersTable.externalId, externalId),
         ),
      );

   if (order) {
      await settleOrder(tx, order.id);
      return;
   }

   await tx
      .update(trackedOrdersTable)
      .set({ until: now })
      .where(
         and(
            eq(trackedOrdersTable.channelId, channelId),
            eq(trackedOrdersTable.externalId, externalId),
         ),
      );
}

/**
 * Dismisses orders that failed for too long and never got into WAE. A saved
 * order keeps its warning: nobody may ship or record an outdated copy just
 * because time passed.
 */
export async function dismissExpired(
   tx: Tx,
   channel: Pick<Channel, 'id' | 'retryWindow'>,
   now: Date,
): Promise<void> {
   const rows = await tx
      .select({ failure: importFailuresTable })
      .from(importFailuresTable)
      .leftJoin(
         ordersTable,
         and(
            eq(ordersTable.channelId, importFailuresTable.channelId),
            eq(ordersTable.externalId, importFailuresTable.externalId),
         ),
      )
      .where(
         and(
            eq(importFailuresTable.channelId, channel.id),
            isNull(importFailuresTable.dismissedAt),
            isNull(ordersTable.id),
         ),
      );

   for (const { failure } of rows) {
      if (isOver(dismissalOf(failure, channel), now)) {
         await dismiss(tx, failure, now);
      }
   }
}
