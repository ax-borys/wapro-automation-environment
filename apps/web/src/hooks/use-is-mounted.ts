import { useSyncExternalStore } from 'react';

const subscribeToNothing = () => () => {};

/** False during server rendering and hydration, true once in the browser. */
export const useIsMounted = (): boolean =>
   useSyncExternalStore(
      subscribeToNothing,
      () => true,
      () => false,
   );
