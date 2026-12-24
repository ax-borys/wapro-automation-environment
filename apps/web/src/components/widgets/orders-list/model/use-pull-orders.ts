import { useEffect, useEffectEvent, useState } from 'react';
import { syncChannels } from '@/entities/channel';
import { useError } from '@/entities/error';
import {
   loadWorkList,
   reloadWorkList,
   useWorkListStore,
} from '@/entities/order';
import { useOrdersListStore } from './store';

export type FailedChannel = { channel: string; error: string };

/**
 * Shows the saved orders at once, then what the channels have new. After that,
 * pulls only when asked, so the list doesn't move under the user's hands.
 */
export function usePullOrders() {
   const { raiseError } = useError();
   const isLoaded = useWorkListStore((s) => s.workList !== null);
   const isSynced = useOrdersListStore((s) => s.isSynced);
   const setSynced = useOrdersListStore((s) => s.setSynced);
   // The first load and sync start by themselves.
   const [isPulling, setIsPulling] = useState(!isLoaded || !isSynced);
   const [failedChannels, setFailedChannels] = useState<Array<FailedChannel>>(
      [],
   );

   const syncAndShow = async () => {
      setSynced();

      const results = await syncChannels(raiseError);

      setFailedChannels(
         results.flatMap(({ channel, error }) =>
            error === null ? [] : [{ channel, error }],
         ),
      );
      await reloadWorkList();
   };

   const pull = () => {
      setIsPulling(true);
      // On failure the error dialog explains; what the list showed stays.
      syncAndShow()
         .catch(raiseError)
         .finally(() => setIsPulling(false));
   };

   const start = useEffectEvent(() => {
      if (!isPulling) {
         return;
      }

      // Another page may have loaded the list already.
      const shown = isLoaded ? Promise.resolve() : loadWorkList();

      shown
         .then(() => (isSynced ? undefined : syncAndShow()))
         .catch(raiseError)
         .finally(() => setIsPulling(false));
   });

   useEffect(() => start(), []);

   return { pull, isPulling, failedChannels };
}
