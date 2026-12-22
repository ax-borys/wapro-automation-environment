import { useCallback, useEffect, useState } from 'react';
import { useError } from '@/entities/error';

/**
 * Data loaded when the component appears; null until then. `load` has to stay
 * the same function between renders, or it loads again. Failures open the
 * error dialog.
 */
export function useLoaded<T>(load: () => Promise<T>) {
   const [data, setData] = useState<T | null>(null);
   const { raiseError } = useError();

   const reload = useCallback(
      () => load().then(setData, raiseError),
      [load, raiseError],
   );

   useEffect(() => {
      void reload();
   }, [reload]);

   return { data, setData, reload };
}
