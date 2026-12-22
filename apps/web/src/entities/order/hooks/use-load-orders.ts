import type { FullOrder } from '@wae/contract';
import { useCallback } from 'react';
import { useOrdersStore } from '../orders.store';

/**
 * Loads orders into the store and returns their ids. An order changed while
 * the answer was on its way, e.g. recorded, keeps its newer state.
 */
export function useLoadOrders() {
   const saveOrders = useOrdersStore((s) => s.saveOrders);

   return useCallback(
      async (load: () => Promise<Array<FullOrder>>) => {
         const before = useOrdersStore.getState().orders;
         const loaded = await load();
         const now = useOrdersStore.getState().orders;

         saveOrders(
            loaded.filter(
               ({ id }) => now[id]?.original === before[id]?.original,
            ),
         );

         return loaded.map(({ id }) => id);
      },
      [saveOrders],
   );
}
