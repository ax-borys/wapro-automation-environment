import { idSchema } from '@wae/contract';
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
   recordReturn,
   recordReturnInputSchema,
   refundOrder,
   restoreItems,
   restoreItemsInputSchema,
   restoreOrders,
   restoreOrdersInputSchema,
   setDelivered,
   setDeliveredInputSchema,
   trackOrder,
   trackOrderInputSchema,
   undoReturn,
   undoReturnInputSchema,
   untrackOrder,
} from '@wae/order';
import {
   updateFiscalNumber,
   updateFiscalNumberInputSchema,
} from '@wae/receipt';
import { Hono } from 'hono';
import * as v from 'valibot';
import { ok } from '../helpers/ok';
import {
   valibotJsonMiddleware as json,
   valibotQueryMiddleware as query,
} from '../helpers/valibot-middleware';
import { pushShipping } from '../sync/push-shipping';
import { syncChannels } from '../sync/sync-channels';
import { recordInputSchema, recordWithDocuments } from './record';
import { refundsInputSchema } from './refunds';

/** The order an item belongs to, which the answer returns as it is now. */
const ofOrder = { orderId: idSchema };

/** Runs a change, then loads the orders it returned the ids of. */
async function change(
   run: (tx: Tx) => Promise<Array<string>>,
): Promise<Array<FullOrder>> {
   const ids = await db.transaction(run);

   return db.transaction((tx) => getOrders(tx, ids));
}

/** Like change(), and tells the orders' channels. */
async function changeAndPush(run: (tx: Tx) => Promise<Array<string>>) {
   const orders = await change(run);

   await pushShipping(orders);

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
            await change(async (tx) => [
               (await updateFiscalNumber(tx, c.req.valid('json'))).orderId,
            ]),
         ),
      ),
   )
   .post('/cancel', json(cancelOrdersInputSchema), async (c) =>
      c.json(
         ok(
            await changeAndPush(async (tx) =>
               (await cancelOrders(tx, c.req.valid('json'))).map((o) => o.id),
            ),
         ),
      ),
   )
   .post('/restore', json(restoreOrdersInputSchema), async (c) =>
      c.json(
         ok(
            await changeAndPush(async (tx) =>
               (await restoreOrders(tx, c.req.valid('json'))).map((o) => o.id),
            ),
         ),
      ),
   )
   .put(
      '/document-type',
      json(changeRequiredDocumentTypeInputSchema),
      async (c) =>
         c.json(
            ok(
               await change(async (tx) => [
                  (await changeRequiredDocumentType(tx, c.req.valid('json')))
                     .id,
               ]),
            ),
         ),
   )
   .put(
      '/shipping-status',
      json(changeShippingStatusInputSchema),
      async (c) => {
         const input = c.req.valid('json');

         return c.json(
            ok(
               await changeAndPush(async (tx) => {
                  await changeShippingStatus(tx, input);
                  return [input.orderId];
               }),
            ),
         );
      },
   )
   .put(
      '/tracking-numbers',
      json(markTrackingNumbersInputSchema),
      async (c) =>
         c.json(
            ok(
               await changeAndPush((tx) =>
                  markTrackingNumbers(tx, c.req.valid('json')),
               ),
            ),
         ),
   )
   .put('/delivered', json(setDeliveredInputSchema), async (c) => {
      const input = c.req.valid('json');

      return c.json(
         ok(
            await changeAndPush(async (tx) => {
               await setDelivered(tx, input);
               return [input.orderId];
            }),
         ),
      );
   })
   .put(
      '/restored-items',
      json(v.object({ ...restoreItemsInputSchema.entries, ...ofOrder })),
      async (c) => {
         const { orderId, ...input } = c.req.valid('json');

         return c.json(
            ok(
               await changeAndPush(async (tx) => {
                  await restoreItems(tx, input);
                  return [orderId];
               }),
            ),
         );
      },
   )
   .post('/refunds', json(refundsInputSchema), async (c) => {
      const { orderId, refunds } = c.req.valid('json');

      return c.json(
         ok(
            await change(async (tx) => {
               for (const refund of refunds) {
                  await refundOrder(tx, { ...refund, orderId });
               }

               return [orderId];
            }),
         ),
      );
   })
   .post(
      '/returns',
      json(v.object({ ...recordReturnInputSchema.entries, ...ofOrder })),
      async (c) => {
         const { orderId, ...input } = c.req.valid('json');

         return c.json(
            ok(
               await change(async (tx) => {
                  await recordReturn(tx, input);
                  return [orderId];
               }),
            ),
         );
      },
   )
   .post(
      '/returns/undo',
      json(v.object({ ...undoReturnInputSchema.entries, ...ofOrder })),
      async (c) => {
         const { orderId, ...input } = c.req.valid('json');

         return c.json(
            ok(
               await change(async (tx) => {
                  await undoReturn(tx, input);
                  return [orderId];
               }),
            ),
         );
      },
   )
   .put(
      '/tracked',
      json(v.object({ ...trackOrderInputSchema.entries, tracked: v.boolean() })),
      async (c) => {
         const { tracked, ...input } = c.req.valid('json');

         return c.json(
            ok(
               await change(async (tx) => {
                  await (tracked ? trackOrder : untrackOrder)(tx, input);
                  return [input.orderId];
               }),
            ),
         );
      },
   )
   .post('/failures/dismiss', json(dismissFailureInputSchema), async (c) => {
      await db.transaction((tx) => dismissFailure(tx, c.req.valid('json')));

      return c.json(ok(null));
   });
