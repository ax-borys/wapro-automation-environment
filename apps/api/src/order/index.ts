import type { FullOrder } from '@wae/contract';
import type { Tx } from '@wae/db';
import { db } from '@wae/db';
import {
   cancelOrders,
   cancelOrdersInputSchema,
   changeRequiredDocumentType,
   changeRequiredDocumentTypeInputSchema,
   changeShippingStatus,
   changeShippingStatusInputSchema,
   dismissFailure,
   dismissFailureInputSchema,
   getFinishedOrders,
   getFinishedOrdersInputSchema,
   getImportFailures,
   getOrders,
   getOrdersToRefund,
   getWorklist,
   getWorklistInputSchema,
   markTrackingNumbers,
   markTrackingNumbersInputSchema,
   refundOrder,
   refundOrderInputSchema,
   restoreItems,
   restoreItemsInputSchema,
   restoreOrders,
   restoreOrdersInputSchema,
   setDelivered,
   setDeliveredInputSchema,
   setReturnedItems,
   setReturnedItemsInputSchema,
   setShipmentItems,
   setShipmentItemsInputSchema,
   setDismissWindow,
   setDismissWindowInputSchema,
   setTrackingWindow,
   setTrackingWindowInputSchema,
} from '@wae/order';
import {
   updateFiscalNumber,
   updateFiscalNumberInputSchema,
} from '@wae/receipt';
import { Hono } from 'hono';
import { ok } from '../helpers/ok';
import {
   valibotJsonMiddleware as json,
   valibotQueryMiddleware as query,
} from '../helpers/valibot-middleware';
import { pushInBackground } from '../sync/push-shipping';
import { syncChannels } from '../sync/sync-channels';
import { recordInputSchema, recordWithDocuments } from './record';

type OrderService<TInput> = (tx: Tx, input: TInput) => Promise<Array<string>>;

/**
 * Runs a service that changes orders, then loads the ones it changed. Their
 * channels are told in the background, if there's something to tell them.
 */
async function change<TInput>(
   service: OrderService<TInput>,
   input: TInput,
): Promise<Array<FullOrder>> {
   const ids = await db.transaction((tx) => service(tx, input));
   const orders = await db.transaction((tx) => getOrders(tx, ids));

   pushInBackground(orders);

   return orders;
}

/** Every change answers with the changed orders. */
export const order = new Hono()
   .post('/sync', async (c) => c.json(ok(await syncChannels())))
   .get('/worklist', query(getWorklistInputSchema), async (c) => {
      const input = c.req.valid('query');

      return c.json(ok(await db.transaction((tx) => getWorklist(tx, input))));
   })
   .get('/finished', query(getFinishedOrdersInputSchema), async (c) => {
      const input = c.req.valid('query');

      return c.json(
         ok(await db.transaction((tx) => getFinishedOrders(tx, input))),
      );
   })
   .get('/attention', async (c) =>
      c.json(
         ok(
            await db.transaction(async (tx) => ({
               toRefund: await getOrdersToRefund(tx),
               failures: await getImportFailures(tx),
            })),
         ),
      ),
   )
   .post('/record', json(recordInputSchema), async (c) =>
      c.json(ok(await recordWithDocuments(c.req.valid('json')))),
   )
   .put('/fiscal-number', json(updateFiscalNumberInputSchema), async (c) =>
      c.json(
         ok(
            await change(
               async (tx, input) => [
                  (await updateFiscalNumber(tx, input)).orderId,
               ],
               c.req.valid('json'),
            ),
         ),
      ),
   )
   .post('/cancel', json(cancelOrdersInputSchema), async (c) =>
      c.json(ok(await change(cancelOrders, c.req.valid('json')))),
   )
   .post('/restore', json(restoreOrdersInputSchema), async (c) =>
      c.json(ok(await change(restoreOrders, c.req.valid('json')))),
   )
   .put(
      '/document-type',
      json(changeRequiredDocumentTypeInputSchema),
      async (c) =>
         c.json(
            ok(await change(changeRequiredDocumentType, c.req.valid('json'))),
         ),
   )
   .put('/shipping-status', json(changeShippingStatusInputSchema), async (c) =>
      c.json(
         ok(await change(changeShippingStatus, c.req.valid('json'))),
      ),
   )
   .put('/tracking-numbers', json(markTrackingNumbersInputSchema), async (c) =>
      c.json(ok(await change(markTrackingNumbers, c.req.valid('json')))),
   )
   .put('/shipment-items', json(setShipmentItemsInputSchema), async (c) =>
      c.json(ok(await change(setShipmentItems, c.req.valid('json')))),
   )
   .put('/delivered', json(setDeliveredInputSchema), async (c) =>
      c.json(ok(await change(setDelivered, c.req.valid('json')))),
   )
   .put('/restored-items', json(restoreItemsInputSchema), async (c) =>
      c.json(ok(await change(restoreItems, c.req.valid('json')))),
   )
   .post('/refunds', json(refundOrderInputSchema), async (c) =>
      c.json(ok(await change(refundOrder, c.req.valid('json')))),
   )
   .put('/returned-items', json(setReturnedItemsInputSchema), async (c) =>
      c.json(ok(await change(setReturnedItems, c.req.valid('json')))),
   )
   .put('/tracking-window', json(setTrackingWindowInputSchema), async (c) =>
      c.json(ok(await change(setTrackingWindow, c.req.valid('json')))),
   )
   .put('/failures/window', json(setDismissWindowInputSchema), async (c) => {
      await db.transaction((tx) => setDismissWindow(tx, c.req.valid('json')));

      return c.json(ok(null));
   })
   .post('/failures/dismiss', json(dismissFailureInputSchema), async (c) => {
      await db.transaction((tx) => dismissFailure(tx, c.req.valid('json')));

      return c.json(ok(null));
   });
