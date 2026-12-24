import { latestOrders, useOrdersStore } from './orders.store';
import { useWorkListStore } from './work-list.store';

/** Takes a dismissed failure off the list, and shows its order so. */
export function showDismissal(failureId: string): void {
   const { orders, saveOrders } = useOrdersStore.getState();
   const { removeFailure, addChanged } = useWorkListStore.getState();
   const dismissed = Object.values(orders).flatMap(({ original }) =>
      original.importFailure?.id === failureId
         ? [
              {
                 ...original,
                 importFailure: {
                    ...original.importFailure,
                    dismissedAt: new Date(),
                 },
              },
           ]
         : [],
   );

   removeFailure(failureId);
   dismissed.forEach((order) => latestOrders.change(order.id, order));
   saveOrders(dismissed);
   addChanged(dismissed.map(({ id }) => id));
}
