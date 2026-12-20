import { useOrdersStore } from '../orders.store';
import { errorModelSchema, useError } from '@/entities/error';

import * as v from 'valibot';

import type { FulfillOrdersInput } from '../api/fulfill-orders';
import { fulfillOrders as fulfillOrdersApi } from '../api/fulfill-orders';
import { useOffersStore } from '@/entities/offer';
import { getOrderStage } from '../utils/get-order-stage';
import type { OrderModel } from '../types';

/** Records the given orders in WAPRO. Orders that aren't ready are skipped. */
export function useFulfillOrders() {
   const { raiseError } = useError();

   const clearDraftFiscalNumber = useOrdersStore(
      (s) => s.clearDraftFiscalNumber,
   );
   const clearDraftInvoiceNumber = useOrdersStore(
      (s) => s.clearDraftInvoiceNumber,
   );

   const startRecording = useOrdersStore((s) => s.startRecording);
   const finishRecording = useOrdersStore((s) => s.finishRecording);

   const attachReceipt = useOrdersStore((s) => s.attachReceipt);
   const attachInvoice = useOrdersStore((s) => s.attachInvoice);
   const shallowPatchOrder = useOrdersStore((s) => s.shallowPatchOrder);

   const fulfillOrders = async (orderIds: Array<OrderModel['id']>) => {
      // Read at call time, so a number saved just before recording is included.
      const { orders } = useOrdersStore.getState();
      const { offers } = useOffersStore.getState();
      const fulfillOrdersInput: FulfillOrdersInput = [];

      for (const orderId of new Set(orderIds)) {
         const order = orders[orderId];

         if (getOrderStage(order, offers) !== 'ready') {
            continue;
         }

         startRecording(order.id);

         if (order.invoice.draft.number) {
            fulfillOrdersInput.push({
               orderId: order.id,
               number: order.invoice.draft.number,
            });
         } else if (order.receipt.draft.fiscalNumber) {
            fulfillOrdersInput.push({
               orderId: order.id,
               fiscalNumber: order.receipt.draft.fiscalNumber,
            });
         }
      }

      if (!fulfillOrdersInput.length) {
         return;
      }

      try {
         const receiptsAndInvoices = await fulfillOrdersApi(fulfillOrdersInput);

         receiptsAndInvoices.forEach((receiptOrInvoice) => {
            if ('fiscalNumber' in receiptOrInvoice) {
               attachReceipt(receiptOrInvoice.orderId, {
                  ...receiptOrInvoice,
                  createdAt: new Date(receiptOrInvoice.createdAt),
               });

               clearDraftFiscalNumber(receiptOrInvoice.orderId);
            } else {
               attachInvoice(receiptOrInvoice.orderId, {
                  ...receiptOrInvoice,
                  createdAt: new Date(receiptOrInvoice.createdAt),
               });

               clearDraftInvoiceNumber(receiptOrInvoice.orderId);
            }

            //TODO+FIX: return FullOrder from endpoing and pass it to patchOrder.
            shallowPatchOrder({
               id: receiptOrInvoice.orderId,
               status: 'FULFILLED',
               fulfilledAt: new Date(),
            });
         });
      } catch (error) {
         const parsedError = v.safeParse(errorModelSchema, error);

         if (parsedError.success) {
            raiseError(parsedError.output);
         }
      } finally {
         fulfillOrdersInput.forEach((input) => finishRecording(input.orderId));
      }
   };

   return fulfillOrders;
}
