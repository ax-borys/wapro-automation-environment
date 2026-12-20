import { fetchPendingOrders } from '../api/fetch-pending-orders';
import { serverFullOrderToOrderModel } from '../mappers/server-full-order-to-order-model';
import { useOrdersStore } from '../orders.store';
import type { OrderModel } from '../types';

/** Pulls pending orders, keeping what was done to them locally (selection, typed numbers). */
export function useFetchPendingOrders(): () => Promise<Array<OrderModel>> {
   return async () => {
      const orders = await fetchPendingOrders();

      // Read after the response: the user can keep working during the pull.
      const { orders: storedOrders, getStatus } = useOrdersStore.getState();

      return orders.map((order) => {
         const storedOrder = storedOrders[order.id];

         // Recorded during the pull, so the response is out of date. Using it
         // would offer the order for recording a second time.
         if (storedOrder && getStatus(order.id) === 'RECORDED') {
            return storedOrder;
         }

         return serverFullOrderToOrderModel(
            order,
            storedOrder
               ? {
                    isSelected: storedOrder.isSelected,
                    invoice: storedOrder.invoice,
                    receipt: storedOrder.receipt,
                 }
               : undefined,
         );
      });
   };
}
