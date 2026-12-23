import { recordingCopyOf } from '@wae/kernel';
import { startOfDay } from 'date-fns';
import { fetchWorklist } from '../api/orders';
import { useOrdersStore } from '../orders.store';
import type { OrderModel } from '../types';
import { getOrderStage } from '../utils/get-order-stage';
import { useLoadOrders } from './use-load-orders';
import { useOrderChanges } from './use-order-changes';

/** Records the given orders in WAPRO, all or none. Skips ones not ready. */
export function useRecordOrders() {
   const { record } = useOrderChanges();
   const loadOrders = useLoadOrders();

   return async (ids: Array<OrderModel['id']>): Promise<boolean> => {
      // Read at call time, so a number saved just before is included.
      const { orders, setRecording } = useOrdersStore.getState();
      const readyIds = [...new Set(ids)].filter(
         (id) => getOrderStage(orders[id]) === 'ready',
      );

      if (!readyIds.length) {
         return false;
      }

      const receipts: Array<{
         orderId: string;
         fiscalNumber: string;
         number?: string;
      }> = [];
      const invoices: Array<{ orderId: string; number: string }> = [];

      for (const orderId of readyIds) {
         const { original, draft } = orders[orderId];

         if (original.requiredDocumentType === 'INVOICE') {
            invoices.push({ orderId, number: draft.invoiceNumber ?? '' });
         } else {
            receipts.push({
               orderId,
               fiscalNumber: draft.fiscalNumber ?? '',
               ...(draft.receiptNumber && { number: draft.receiptNumber }),
            });
         }
      }

      setRecording(readyIds, true);

      const isRecorded = await record({
         // The API refuses orders that aren't what staff see here.
         orders: readyIds.map((id) => recordingCopyOf(orders[id].original)),
         ...(receipts.length && { receipts }),
         ...(invoices.length && { invoices }),
      });

      setRecording(readyIds, false);

      if (!isRecorded) {
         // Shows what changed. The error dialog already says what went wrong.
         await loadOrders(() => fetchWorklist(startOfDay(new Date()))).catch(
            () => null,
         );
      }

      return isRecorded;
   };
}
