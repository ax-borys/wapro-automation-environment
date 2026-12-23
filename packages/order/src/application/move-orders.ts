import { idSchema } from '@wae/contract';
import type { Tx } from '@wae/db';
import * as v from 'valibot';
import {
   markCancelled,
   markPending,
   markRecorded,
} from '../services/move-orders';
import { requestPush } from '../services/request-push';

const orderIdsSchema = v.pipe(v.array(idSchema), v.nonEmpty());

type OrderIds = v.InferOutput<typeof orderIdsSchema>;

export const recordOrdersInputSchema = orderIdsSchema;

/**
 * Call it before creating the documents, in the same transaction. The order
 * data is frozen from here on: imports only follow shipping and removals.
 * Already recorded orders are accepted too, so creating a document has to
 * check for an existing one itself.
 */
export const recordOrders = (tx: Tx, ids: OrderIds): Promise<Array<string>> =>
   markRecorded(tx, ids);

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
