import type { RecordingCopy } from '@wae/contract';
import { idSchema, recordingCopySchema } from '@wae/contract';
import { conflict } from '@wae/error';
import { recordingCopyOf, recordingDifferences } from '@wae/kernel';
import { isUnique } from '@wae/lib';
import type { Tx } from '@wae/db';
import * as v from 'valibot';
import {
   markCancelled,
   markPending,
   markRecorded,
} from '../services/move-orders';
import { getOrders } from '../services/get-orders';
import { requestPush } from '../services/request-push';

const orderIdsSchema = v.pipe(v.array(idSchema), v.nonEmpty());

type OrderIds = v.InferOutput<typeof orderIdsSchema>;

export const recordOrdersInputSchema = v.pipe(
   v.array(recordingCopySchema),
   v.nonEmpty(),
   v.check(
      (orders) => isUnique(orders.map(({ orderId }) => orderId)),
      'Each order can be recorded once.',
   ),
);

/** Throws when an order isn't what staff saw, and says what is different. */
async function refuseChanged(
   tx: Tx,
   seen: Array<RecordingCopy>,
): Promise<void> {
   const orders = await getOrders(
      tx,
      seen.map(({ orderId }) => orderId),
   );
   const problems = orders
      .filter(({ status }) => status === 'PENDING')
      .flatMap((order) => {
         const copy = seen.find(({ orderId }) => orderId === order.id);
         const differences = copy
            ? recordingDifferences(copy, recordingCopyOf(order))
            : [];

         return differences.length
            ? [`${order.externalId} (${differences.join('; ')})`]
            : [];
      });

   if (problems.length) {
      throw conflict(
         `These orders changed since you saw them: ${problems.join(', ')}.`,
      );
   }
}

/**
 * Call it before creating the documents, in the same transaction. The order
 * data is frozen from here on: imports only follow shipping and removals.
 * Already recorded orders are accepted too, so creating a document has to
 * check for an existing one itself. Each order comes with what staff saw of it:
 * a sync may have changed it since.
 */
export async function recordOrders(
   tx: Tx,
   orders: v.InferOutput<typeof recordOrdersInputSchema>,
): Promise<Array<string>> {
   await refuseChanged(tx, orders);

   return markRecorded(
      tx,
      orders.map(({ orderId }) => orderId),
   );
}

export const cancelOrdersInputSchema = orderIdsSchema;

/** Staff cancel, and the channel has to be told. */
export async function cancelOrders(
   tx: Tx,
   ids: OrderIds,
): Promise<Array<string>> {
   await requestPush(tx, await markCancelled(tx, ids, 'STAFF'));

   return [...new Set(ids)];
}

export const restoreOrdersInputSchema = orderIdsSchema;

/** Puts cancelled orders back to pending, and the channel has to be told. */
export async function restoreOrders(
   tx: Tx,
   ids: OrderIds,
): Promise<Array<string>> {
   await requestPush(tx, await markPending(tx, ids));

   return [...new Set(ids)];
}
