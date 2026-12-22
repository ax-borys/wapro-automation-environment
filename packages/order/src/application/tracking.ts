import { importFailuresTable, ordersTable, trackedOrdersTable } from '@wae/db';
import { RECORDED_STATUSES } from '@wae/contract';
import { invalidReference } from '@wae/error';
import type { TrackOrdersInput } from '@wae/contract';
import type { Tx } from '@wae/db';
import { idSchema } from '@wae/contract';
import { newId } from '@wae/lib';
import { and, eq, lt } from 'drizzle-orm';
import * as v from 'valibot';
import type { OrderIdInput } from '../utils/schemas';
import { orderIdInputSchema } from '../utils/schemas';

export const ordersToTrackInputSchema = v.object({ channelId: idSchema });

/**
 * The input of the channel's trackOrders: its rows of tracked_orders, each
 * saying whether the order is recorded. Rows whose time ran out are deleted
 * first.
 */
export async function ordersToTrack(
   tx: Tx,
   { channelId }: v.InferOutput<typeof ordersToTrackInputSchema>,
): Promise<TrackOrdersInput> {
   await tx
      .delete(trackedOrdersTable)
      .where(
         and(
            eq(trackedOrdersTable.channelId, channelId),
            lt(trackedOrdersTable.until, new Date()),
         ),
      );

   const rows = await tx.query.trackedOrdersTable.findMany({
      where: { channelId },
      with: { order: { columns: { status: true } } },
   });

   return {
      orders: rows.map((row) => ({
         externalId: row.externalId,
         sourceUpdatedAt: row.sourceUpdatedAt,
         recorded: RECORDED_STATUSES.some((s) => s === row.order?.status),
      })),
   };
}

async function findOrder(tx: Tx, orderId: string) {
   const [order] = await tx
      .select()
      .from(ordersTable)
      .where(eq(ordersTable.id, orderId));

   if (!order) {
      throw invalidReference(`There is no order with such id: #${orderId}`);
   }

   return order;
}

export const trackOrderInputSchema = orderIdInputSchema;

/**
 * Staff force fetching the order again, with no end. Any later change to the
 * order applies the usual rules to the row again.
 */
export async function trackOrder(tx: Tx, { orderId }: OrderIdInput) {
   const order = await findOrder(tx, orderId);
   const values = {
      orderId,
      sourceUpdatedAt: order.sourceUpdatedAt,
      until: null,
   };

   await tx
      .insert(trackedOrdersTable)
      .values({
         id: newId(),
         ...values,
         channelId: order.channelId,
         externalId: order.externalId,
      })
      .onConflictDoUpdate({
         target: [trackedOrdersTable.channelId, trackedOrdersTable.externalId],
         set: values,
      });
}

export const untrackOrderInputSchema = orderIdInputSchema;

/** Staff stop fetching the order. A later change may add it back. */
export async function untrackOrder(tx: Tx, { orderId }: OrderIdInput) {
   const order = await findOrder(tx, orderId);

   await tx
      .delete(trackedOrdersTable)
      .where(
         and(
            eq(trackedOrdersTable.channelId, order.channelId),
            eq(trackedOrdersTable.externalId, order.externalId),
         ),
      );
}

export const dismissFailureInputSchema = v.object({ failureId: idSchema });

/**
 * Staff accept WAE's copy: a saved order can be recorded again, and the order
 * is no longer fetched. If a pull meets it again, the usual flow repeats.
 */
export async function dismissFailure(
   tx: Tx,
   { failureId }: v.InferOutput<typeof dismissFailureInputSchema>,
): Promise<void> {
   const [failure] = await tx
      .select()
      .from(importFailuresTable)
      .where(eq(importFailuresTable.id, failureId));

   if (!failure) {
      throw invalidReference(`There is no failure with such id: #${failureId}`);
   }

   if (failure.dismissedAt) {
      return;
   }

   await tx
      .update(importFailuresTable)
      .set({ dismissedAt: new Date() })
      .where(eq(importFailuresTable.id, failureId));

   await tx
      .delete(trackedOrdersTable)
      .where(
         and(
            eq(trackedOrdersTable.channelId, failure.channelId),
            eq(trackedOrdersTable.externalId, failure.externalId),
         ),
      );
}
