import { useError } from '@/entities/error';
import { dismissFailure } from '../api/orders';
import { useOrdersStore } from '../orders.store';

/**
 * Accepts WAE's copy of an order the channel's last change couldn't be saved
 * for. Resolves to whether it worked.
 */
export function useDismissFailure() {
   const { raiseError } = useError();

   return async (failureId: string): Promise<boolean> => {
      try {
         await dismissFailure(failureId);
      } catch (error) {
         raiseError(error);
         return false;
      }

      const { orders, saveOrders } = useOrdersStore.getState();

      saveOrders(
         Object.values(orders).flatMap(({ original }) =>
            original.importFailure?.id === failureId
               ? [
                    {
                       ...original,
                       importFailure: {
                          ...original.importFailure,
                          dismissedAt: new Date(),
                       },
                       // It is no longer fetched again either.
                       trackedOrder: null,
                    },
                 ]
               : [],
         ),
      );

      return true;
   };
}
