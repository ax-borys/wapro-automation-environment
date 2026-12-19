import { useCallback } from 'react';
import type { OrderModel } from '@/entities/order';
import { useOrdersListStore } from './store';

type Filter = (orders: Array<OrderModel>) => Array<OrderModel>;

export const useOrdersFilter = (): Filter => {
   const filters = useOrdersListStore((s) => s.filters);

   return useCallback<Filter>(
      (orders) => {
         return orders.filter((order) => {
            if (filters.requiredDocumentType !== 'ALL') {
               if (
                  order.requiredDocumentType !== filters.requiredDocumentType
               ) {
                  return false;
               }

               return true;
            }
            return true;
         });
      },
      [filters],
   );
};
