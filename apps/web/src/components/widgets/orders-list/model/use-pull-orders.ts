import { startOfDay } from 'date-fns';
import { useEffect, useEffectEvent, useState } from 'react';
import { useError } from '@/entities/error';
import {
   fetchWorklist,
   mergeOrders,
   syncChannels,
   useLoadOrders,
   useOrdersStore,
} from '@/entities/order';
import { useOrdersListStore } from './store';

export type FailedChannel = { channel: string; error: string };

/**
 * Shows the saved orders at once, then what the channels have new. After that,
 * pulls only when asked, so the list doesn't move under the user's hands.
 */
export function usePullOrders() {
   const { raiseError } = useError();
   const loadOrders = useLoadOrders();
   const setOrderIds = useOrdersListStore((s) => s.setOrderIds);
   const isLoaded = useOrdersListStore((s) => s.orderIds !== null);
   // The first load starts by itself.
   const [isPulling, setIsPulling] = useState(!isLoaded);
   const [failedChannels, setFailedChannels] = useState<Array<FailedChannel>>(
      [],
   );

   const showWorklist = async () => {
      const ids = await loadOrders(() => fetchWorklist(startOfDay(new Date())));
      const { orders } = useOrdersStore.getState();

      const { orderIds } = useOrdersListStore.getState();

      setOrderIds(
         mergeOrders(
            orderIds ?? [],
            ids.map((id) => orders[id]),
         ).map(({ id }) => id),
      );
   };

   const syncAndShow = async () => {
      const results = await syncChannels();

      setFailedChannels(
         results.flatMap(({ channel, error }) =>
            error === null ? [] : [{ channel, error }],
         ),
      );
      await showWorklist();
   };

   const pull = () => {
      setIsPulling(true);
      // On failure the error dialog explains; what the list showed stays.
      syncAndShow()
         .catch(raiseError)
         .finally(() => setIsPulling(false));
   };

   const start = useEffectEvent(() => {
      if (isLoaded) {
         return;
      }

      showWorklist()
         .then(syncAndShow)
         .catch(raiseError)
         .finally(() => setIsPulling(false));
   });

   useEffect(() => start(), []);

   return { pull, isPulling, failedChannels };
}
