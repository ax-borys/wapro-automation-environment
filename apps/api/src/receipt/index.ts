import type { GetReceiptOutput } from '@wae/receipt';
import {
   createReceiptInputSchema,
   createReceipts,
   getReceipts,
   getReceiptsInputSchema,
   updateFiscalNumber,
   updateFiscalNumberInputSchema,
} from '@wae/receipt';
import type { ApiResponse } from '@wae/contract';
import { Hono } from 'hono';
import { valibotJsonMiddleware } from '../helpers/valibot-middleware';
import * as v from 'valibot';
import { db } from '@wae/db';
import { fulfillOrders } from '@wae/order';
import { waproConfig } from './wapro-config';

export const receipt = new Hono()
   .post('/', valibotJsonMiddleware(getReceiptsInputSchema), async (c) => {
      const getReceiptsInput = c.req.valid('json');

      const receipts = await getReceipts(getReceiptsInput);

      return c.json<ApiResponse<Array<GetReceiptOutput>>>({
         data: receipts,
         error: null,
      });
   })
   .put(
      '/fiscal-number',
      valibotJsonMiddleware(updateFiscalNumberInputSchema),
      async (c) => {
         const input = c.req.valid('json');

         const receipt = await db.transaction(async (tx) => {
            const receipt = await updateFiscalNumber(tx, input);

            return receipt;
         });

         return c.json<ApiResponse<typeof receipt>>({
            data: receipt,
            error: null,
         });
      },
   )
   .post(
      '/record',
      valibotJsonMiddleware(
         v.pipe(v.array(createReceiptInputSchema), v.nonEmpty()),
      ),
      async (c) => {
         const input = c.req.valid('json');

         const receipts = await db.transaction(async (tx) => {
            const receipts = await createReceipts(tx, input, waproConfig);

            await fulfillOrders(
               tx,
               receipts.map((receipt) => ({ id: receipt.orderId })),
            );

            return receipts;
         });

         return c.json<ApiResponse<typeof receipts>>(
            {
               data: receipts,
               error: null,
            },
            200,
         );
      },
   );
