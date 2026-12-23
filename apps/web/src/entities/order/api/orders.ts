import type { InferRequestType } from 'hono/client';
import {
   channelSchema,
   fullOrderSchema,
   importFailureSchema,
} from '@wae/contract';
import * as v from 'valibot';
import { ask } from '@/lib/ask';
import { client } from '@/lib/client';

const { order } = client;
const ordersSchema = v.array(fullOrderSchema);

type Json<TRoute> = InferRequestType<TRoute> extends { json: infer TJson }
   ? TJson
   : never;

const syncResultSchema = v.object({
   channel: v.string(),
   error: v.nullable(v.string()),
});

const openFailureSchema = v.object({
   ...importFailureSchema.entries,
   channel: v.pick(channelSchema, ['type', 'name', 'retryWindow']),
   orderId: v.nullable(v.string()),
   isRecorded: v.boolean(),
});

export type OpenFailure = v.InferOutput<typeof openFailureSchema>;

/** Pulls orders from all channels; each says whether that worked. */
export const syncChannels = () =>
   ask(order.sync.$post(), v.array(syncResultSchema));

/** Pending and unsent orders, and the ones finished since the given time. */
export const fetchWorklist = (finishedSince: Date) =>
   ask(
      order.worklist.$get({
         query: { finishedSince: finishedSince.toISOString() },
      }),
      ordersSchema,
   );

/** Orders recorded or cancelled within the dates. */
export const fetchFinishedOrders = ({ from, to }: { from?: Date; to?: Date }) =>
   ask(
      order.finished.$get({
         query: { from: from?.toISOString(), to: to?.toISOString() },
      }),
      ordersSchema,
   );

export const fetchAttention = () =>
   ask(
      order.attention.$get(),
      v.object({
         toRefund: ordersSchema,
         failures: v.array(openFailureSchema),
      }),
   );

export const dismissFailure = (failureId: string) =>
   ask(order.failures.dismiss.$post({ json: { failureId } }), v.null());

export const setDismissWindow = (
   json: Json<typeof order.failures.window.$put>,
) => ask(order.failures.window.$put({ json }), v.null());

/** Every change below answers with the changed orders. */
export const orderChanges = {
   record: (json: Json<typeof order.record.$post>) =>
      ask(order.record.$post({ json }), ordersSchema),
   cancel: (json: Array<string>) =>
      ask(order.cancel.$post({ json }), ordersSchema),
   restore: (json: Array<string>) =>
      ask(order.restore.$post({ json }), ordersSchema),
   setFiscalNumber: (json: { id: string; fiscalNumber: string }) =>
      ask(order['fiscal-number'].$put({ json }), ordersSchema),
   setDocumentType: (json: Json<(typeof order)['document-type']['$put']>) =>
      ask(order['document-type'].$put({ json }), ordersSchema),
   setShippingStatus: (
      json: Json<(typeof order)['shipping-status']['$put']>,
   ) => ask(order['shipping-status'].$put({ json }), ordersSchema),
   markTrackingNumbers: (json: { ids: Array<string>; marked: boolean }) =>
      ask(order['tracking-numbers'].$put({ json }), ordersSchema),
   setShipmentItems: (json: Json<(typeof order)['shipment-items']['$put']>) =>
      ask(order['shipment-items'].$put({ json }), ordersSchema),
   setDelivered: (json: { orderId: string; delivered: boolean }) =>
      ask(order.delivered.$put({ json }), ordersSchema),
   restoreItems: (json: { positionId: string; quantity: number }) =>
      ask(order['restored-items'].$put({ json }), ordersSchema),
   refund: (json: Json<typeof order.refunds.$post>) =>
      ask(order.refunds.$post({ json }), ordersSchema),
   setReturnedItems: (json: Json<(typeof order)['returned-items']['$put']>) =>
      ask(order['returned-items'].$put({ json }), ordersSchema),
   setTrackingWindow: (
      json: Json<(typeof order)['tracking-window']['$put']>,
   ) => ask(order['tracking-window'].$put({ json }), ordersSchema),
};
