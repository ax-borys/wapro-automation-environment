import { useError } from '@/entities/error';
import { cancelOrders } from '../api/cancel-orders';
import { useOrdersStore } from '../orders.store';
import type { OrderModel } from '../types';
import { normalizeDateFields } from '@wae/kernel';

export function useCancelOrders() {
   const { shallowPatchOrder } = useOrdersStore();
   const { raiseError } = useError();

   return async (ids: Array<OrderModel['id']>) => {
      if (!ids.length) {
         return;
      }

      const cancelledOrders = await cancelOrders(ids).catch((error: unknown) =>
         raiseError(error),
      );

      if (!cancelledOrders) {
         return;
      }

      for (const order of cancelledOrders) {
         shallowPatchOrder(
            normalizeDateFields(order, [
               'createdAt',
               'preparedAt',
               'fulfilledAt',
            ]),
         );
      }

      return cancelledOrders;
   };
}
