import type { FullOrder } from '@wae/contract';
import { useMemo } from 'react';
import { useError } from '@/entities/error';
import { orderChanges } from '../api/orders';
import { useOrdersStore } from '../orders.store';

/**
 * Wraps the API's order changes: the changed orders are shown, and a refusal
 * opens the error dialog. Each resolves to whether it worked, so a dialog can
 * return it from its submit handler to stay open.
 */
export function useOrderChanges() {
   const { raiseError } = useError();
   const saveOrders = useOrdersStore((s) => s.saveOrders);

   return useMemo(() => {
      const shown =
         <TInput>(change: (input: TInput) => Promise<Array<FullOrder>>) =>
         async (input: TInput): Promise<boolean> => {
            try {
               saveOrders(await change(input));
               return true;
            } catch (error) {
               raiseError(error);
               return false;
            }
         };

      return {
         record: shown(orderChanges.record),
         cancel: shown(orderChanges.cancel),
         restore: shown(orderChanges.restore),
         setFiscalNumber: shown(orderChanges.setFiscalNumber),
         setDocumentType: shown(orderChanges.setDocumentType),
         setShippingStatus: shown(orderChanges.setShippingStatus),
         markTrackingNumbers: shown(orderChanges.markTrackingNumbers),
         setShipmentItems: shown(orderChanges.setShipmentItems),
         setDelivered: shown(orderChanges.setDelivered),
         restoreItems: shown(orderChanges.restoreItems),
         refund: shown(orderChanges.refund),
         setReturnedItems: shown(orderChanges.setReturnedItems),
         setTrackingWindow: shown(orderChanges.setTrackingWindow),
      };
   }, [raiseError, saveOrders]);
}
