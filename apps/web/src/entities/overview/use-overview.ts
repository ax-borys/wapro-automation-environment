import type { Overview } from '@wae/contract';
import { useState } from 'react';
import { emptyOverview } from './empty-overview';
import { useOverviewStore } from './overview.store';

type ShownOverview = { overview: Overview; isLoading: boolean };

/**
 * The numbers of the home page. Until the first answer they're all zeros, with
 * the right days and hours. Those depend on today, and the page is prerendered:
 * render them only when `useIsMounted()`.
 */
export function useOverview(): ShownOverview {
   const overview = useOverviewStore((s) => s.overview);
   const [empty] = useState(() => emptyOverview(new Date()));

   return { overview: overview ?? empty, isLoading: overview === null };
}
