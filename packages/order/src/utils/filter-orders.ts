import type { Order } from '@wae/types';
import type { SrcExternalId } from '@wae/kernel';
import { mapBySrcExternalId } from '@wae/kernel';

export function filterNewOrdersBySrcExternalId<T extends SrcExternalId>(
   ordersInput: Array<T>,
   existingOrders: Array<Pick<Order, 'src' | 'externalId'>>,
): Array<T> {
   const [mappedExistingOrders, key] = mapBySrcExternalId(existingOrders);

   return ordersInput.filter(
      (orderInput) =>
         !mappedExistingOrders.has(key(orderInput.src, orderInput.externalId)),
   );
}
