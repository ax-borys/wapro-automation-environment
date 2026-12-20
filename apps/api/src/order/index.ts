import { requiredEnv } from '@wae/core';
import { Hono } from 'hono';
import * as allegro from '@wae/allegro';
import * as v from 'valibot';
import type {
   ApiResponse,
   FullOrder,
   invoiceSchema,
   receiptSchema,
} from '@wae/types';
import type { FetchOrdersFilterInput } from '@wae/order';
import {
   changeRequiredDocumentType,
   changeRequiredDocumentTypeInputSchema,
   fetchOrders,
   fetchOrdersFilterSchema,
   fulfillOrders,
   getFulfilledOrdersByFilter,
   getFulfilledOrdersByFilterInputSchema,
   cancelOrders,
   cancelOrdersInputSchema,
   syncOrders,
   syncOrdersInputSchema,
} from '@wae/order';
import { db } from '@wae/db';
import { valibotJsonMiddleware } from '../helpers/valibot-middleware';
import { createReceiptInputSchema, createReceipts } from '@wae/receipt';
import { approveInvoiceInputSchema, approveInvoices } from '@wae/invoice';
import { waproConfig } from '../receipt/wapro-config';
import { saveAllegroOrders } from './save-allegro-orders';
import { holdCursorAtPendingOrders } from './hold-cursor';

export const order = new Hono()
   .put(
      '/required-document-type',
      valibotJsonMiddleware(changeRequiredDocumentTypeInputSchema),
      async (c) => {
         const input = c.req.valid('json');

         const order = await db.transaction(async (tx) =>
            changeRequiredDocumentType(tx, input),
         );

         return c.json<ApiResponse<typeof order>>({
            data: order,
            error: null,
         });
      },
   )
   .post(
      '/fulfill/orders',

      valibotJsonMiddleware(
         v.pipe(
            v.array(
               v.union([createReceiptInputSchema, approveInvoiceInputSchema]),
            ),
            v.nonEmpty(),
         ),
      ),
      async (c) => {
         type CreateReceiptInput = v.InferOutput<
            typeof createReceiptInputSchema
         >;
         type ApproveInvoiceInput = v.InferOutput<
            typeof approveInvoiceInputSchema
         >;

         type Receipt = v.InferOutput<typeof receiptSchema>;
         type Invoice = v.InferOutput<typeof invoiceSchema>;

         const ordersDataInput = c.req.valid('json');

         const result = await db.transaction(async (tx) => {
            const createReceiptsInput: Array<CreateReceiptInput> = [];
            const approveInvoicesInput: Array<ApproveInvoiceInput> = [];

            ordersDataInput.forEach((orderDataInput) => {
               if ('fiscalNumber' in orderDataInput) {
                  createReceiptsInput.push(orderDataInput);
               } else {
                  approveInvoicesInput.push(orderDataInput);
               }
            });

            const receipts = createReceiptsInput.length
               ? await createReceipts(tx, createReceiptsInput, waproConfig)
               : [];

            const invoices = approveInvoicesInput.length
               ? await approveInvoices(tx, approveInvoicesInput)
               : [];

            const receiptsAndInvoices: Array<Receipt | Invoice> = [
               ...receipts,
               ...invoices,
            ];

            await fulfillOrders(
               tx,
               receiptsAndInvoices.map(({ orderId }) => ({ id: orderId })),
            );

            return receiptsAndInvoices;
         });

         return c.json<ApiResponse<typeof result>>({
            data: result,
            error: null,
         });
      },
   )
   .post(
      '/orders/fulfilled',
      valibotJsonMiddleware(getFulfilledOrdersByFilterInputSchema),
      async (c) => {
         const input = c.req.valid('json');

         const data = await getFulfilledOrdersByFilter(input);

         return c.json<ApiResponse<Array<FullOrder>>>({
            data,
            error: null,
         });
      },
   )
   .get('/orders/pending', async (c) => {
      const cursorName = 'processingOrders';

      const usersInfo = allegro.getUserNames().map((name) => ({
         name,
         cursor: allegro.fetchCursor(name, cursorName),
      }));

      const pulled = await allegro.pullProcessingOrdersSince(usersInfo);
      const allegroOrders = Object.values(pulled).flatMap(
         ({ orders }) => orders,
      );

      const result = await db.transaction(async (tx) => {
         await saveAllegroOrders(tx, allegroOrders);
         // Saving leaves existing orders as they are, so update them here.
         await syncOrders(tx, v.parse(syncOrdersInputSchema, allegroOrders));

         const fetchOrdersFilter = v.parse(fetchOrdersFilterSchema, {
            status: 'PROCESSING',
            // Also checked to be a valid date at startup (config/init-allegro-storage.ts).
            createdAtGte: requiredEnv(
               'ALLEGRO_INITIAL_CURSOR_UPDATED_AT_ISO_DATE',
            ),
         } satisfies FetchOrdersFilterInput);

         return fetchOrders(tx, fetchOrdersFilter);
      });

      const pendingAllegroOrders = result.filter(
         (order) => order.src === 'allegro',
      );

      // Cursors move only after the orders are safely stored, and never past an
      // order that is still pending.
      for (const [name, { cursor }] of Object.entries(pulled)) {
         allegro.saveCursor(
            name,
            cursorName,
            holdCursorAtPendingOrders(cursor, pendingAllegroOrders),
         );
      }

      return c.json<ApiResponse<Array<FullOrder>>>({
         data: result,
         error: null,
      });
   })
   .post(
      '/orders/cancel',
      valibotJsonMiddleware(cancelOrdersInputSchema),
      async (c) => {
         const cancelOrdersInput = c.req.valid('json');

         const cancelledOrders = await db.transaction((tx) =>
            cancelOrders(tx, cancelOrdersInput),
         );

         return c.json<ApiResponse<typeof cancelledOrders>>({
            data: cancelledOrders,
            error: null,
         });
      },
   )
   .get('/mock/orders/peinding', async (c) => {
      const orders = [
         {
            id: 1001,
            customerId: 501,
            fulfilledAt: new Date('2025-01-15T14:30:00Z'),
            customer: {
               id: 501,
               firstName: 'Anna',
               lastName: 'Kowalska',
               companyName: null,
               email: 'anna.kowalska@example.com',
               phoneNumber: '+48123456789',
               externalId: 'cust_ext_501',
            },
            positions: [
               {
                  orderId: 1001,
                  offer: {
                     id: 1,
                     externalId: '1',
                     src: 'curl',
                     title: 'Geforce RTX 5090',
                     imgSrc: 'http://localhost:8082/public/rtx5090.jpg',
                     approved: true,
                  },
                  quantity: 2,
                  price: 20_000,
               },
               {
                  orderId: 1001,
                  offer: {
                     id: 2,
                     externalId: '2',
                     src: 'curl',
                     title: 'Geforce RTX 5080',
                     imgSrc: 'http://localhost:8082/public/rtx5080.png',
                     approved: true,
                  },
                  quantity: 1,
                  price: 6500,
               },
            ],
            externalId: 'order_ext_1001',
            src: 'shop_a',
            status: 'COMPLETED',
            totalToPay: 46_500,
            totalPaid: 46_500,
            paymentMethod: 'PREPAID' as const,
            deliveryAddress: {
               postalCode: '00-001',
               street: 'Marszałkowska 10',
               apartament: '4B',
               countryCode: 'PL',
               city: 'Warsaw',
            },
            packages: 1,
            preparedAt: new Date('2025-01-14T09:00:00Z'),
            createdAt: new Date('2025-01-12T10:15:00Z'),
         },
      ];

      return c.json<ApiResponse<typeof orders>>({
         data: orders,
         error: null,
      });
   });
