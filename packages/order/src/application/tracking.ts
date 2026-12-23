import {
   channelsTable,
   importFailuresTable,
   trackedOrdersTable,
} from '@wae/db';
import { businessRuleViolation, invalidReference } from '@wae/error';
import type { ImportFailure, TrackOrdersInput } from '@wae/contract';
import type { Tx } from '@wae/db';
import { idSchema } from '@wae/contract';
import { isCopyFinal, windowInputSchema } from '@wae/kernel';
import { newId } from '@wae/lib';
import { eq } from 'drizzle-orm';
import * as v from 'valibot';
import { dismiss, dismissExpired } from '../services/dismiss';
import { loadOrderFacts } from '../services/order-facts';
import { settleOrder } from '../services/settle-order';

export const ordersToTrackInputSchema = v.object({ channelId: idSchema });

/**
 * The input of the channel's trackOrders: its rows of tracked_orders that
 * haven't ended, each saying whether only shipping counts. Failed imports
 * whose time is over are dismissed first.
 */
export async function ordersToTrack(
   tx: Tx,
   { channelId }: v.InferOutput<typeof ordersToTrackInputSchema>,
): Promise<TrackOrdersInput> {
   const [channel] = await tx
      .select()
      .from(channelsTable)
      .where(eq(channelsTable.id, channelId));

   if (!channel) {
      throw invalidReference(`There is no channel with such id: #${channelId}`);
   }

   const now = new Date();

   await dismissExpired(tx, channel, now);

   const rows = await tx.query.trackedOrdersTable.findMany({
      where: {
         channelId,
         OR: [{ until: { isNull: true } }, { until: { gt: now } }],
      },
      with: {
         order: {
            columns: { status: true },
            with: { importFailure: { columns: { dismissedAt: true } } },
         },
      },
   });

   return {
      orders: rows.map((row) => ({
         externalId: row.externalId,
         sourceUpdatedAt: row.sourceUpdatedAt,
         recorded: row.order !== null && isCopyFinal(row.order),
      })),
   };
}

export const setTrackingWindowInputSchema = v.object({
   orderId: idSchema,
   /** null = the channel's, 0 = don't track it, -1 = always track it. */
   window: v.nullable(windowInputSchema),
});

/** Staff choose how long the order is tracked. It lasts until they change it. */
export async function setTrackingWindow(
   tx: Tx,
   { orderId, window }: v.InferOutput<typeof setTrackingWindowInputSchema>,
): Promise<Array<string>> {
   const { channelId, externalId, sourceUpdatedAt } = await loadOrderFacts(
      tx,
      orderId,
   );

   await tx
      .insert(trackedOrdersTable)
      .values({
         id: newId(),
         channelId,
         externalId,
         orderId,
         sourceUpdatedAt,
         window,
      })
      .onConflictDoUpdate({
         target: [trackedOrdersTable.channelId, trackedOrdersTable.externalId],
         set: { window },
      });
   await settleOrder(tx, orderId);

   return [orderId];
}

async function findFailure(tx: Tx, failureId: string): Promise<ImportFailure> {
   const [failure] = await tx
      .select()
      .from(importFailuresTable)
      .where(eq(importFailuresTable.id, failureId));

   if (!failure) {
      throw invalidReference(`There is no failure with such id: #${failureId}`);
   }

   return failure;
}

export const setDismissWindowInputSchema = v.object({
   failureId: idSchema,
   /** null = the channel's, -1 = only staff dismiss it. */
   window: v.nullable(windowInputSchema),
});

/** Staff choose when an order that isn't in WAE is dismissed by itself. */
export async function setDismissWindow(
   tx: Tx,
   { failureId, window }: v.InferOutput<typeof setDismissWindowInputSchema>,
): Promise<void> {
   const { channelId, externalId } = await findFailure(tx, failureId);
   const order = await tx.query.ordersTable.findFirst({
      columns: { id: true },
      where: { channelId, externalId },
   });

   if (order) {
      throw businessRuleViolation(
         `Order ${externalId} is in WAE, so only staff dismiss its failure.`,
      );
   }

   await tx
      .update(importFailuresTable)
      .set({ dismissWindow: window })
      .where(eq(importFailuresTable.id, failureId));
}

export const dismissFailureInputSchema = v.object({ failureId: idSchema });

/**
 * Staff decide that a failed order is invalid, or, if it's saved, that WAE's
 * copy is good enough to record. A later change of the order on the channel
 * brings the failure back.
 */
export async function dismissFailure(
   tx: Tx,
   { failureId }: v.InferOutput<typeof dismissFailureInputSchema>,
): Promise<void> {
   const failure = await findFailure(tx, failureId);

   if (!failure.dismissedAt) {
      await dismiss(tx, failure, new Date());
   }
}
