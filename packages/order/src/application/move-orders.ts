import type { Order } from '@wae/contract';
import { idSchema } from '@wae/contract';
import type { Tx } from '@wae/db';
import * as v from 'valibot';
import {
   markCancelled,
   markPending,
   markRecorded,
} from '../services/move-orders';

const orderIdsSchema = v.pipe(v.array(idSchema), v.nonEmpty());

type OrderIds = v.InferOutput<typeof orderIdsSchema>;

export const recordOrdersInputSchema = orderIdsSchema;

/**
 * Call it before creating the documents, in the same transaction. The order
 * data is frozen from here on: imports only follow shipping and removals.
 * Already recorded orders are returned too, so creating a document has to
 * check for an existing one itself.
 */
export const recordOrders = (tx: Tx, ids: OrderIds): Promise<Array<Order>> =>
   markRecorded(tx, ids);

export const cancelOrdersInputSchema = orderIdsSchema;

/** Staff cancel; the caller then tells the channel (fulfillmentPushOf). */
export const cancelOrders = (tx: Tx, ids: OrderIds): Promise<Array<Order>> =>
   markCancelled(tx, ids, 'STAFF');

export const restoreOrdersInputSchema = orderIdsSchema;

/** Puts cancelled orders back to pending. */
export const restoreOrders = (tx: Tx, ids: OrderIds): Promise<Array<Order>> =>
   markPending(tx, ids);
