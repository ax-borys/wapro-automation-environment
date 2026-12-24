import { loadChannels } from '@/entities/channel';
import { loadWorkList } from '@/entities/order';
import { fetchOverview } from './api';
import { useOverviewStore } from './overview.store';

async function loadOverview(): Promise<void> {
   const answer = await fetchOverview();

   useOverviewStore.getState().showOverview(answer);
}

async function update(): Promise<void> {
   useOverviewStore.setState({ isUpdating: true });

   const results = await Promise.allSettled([
      loadOverview(),
      loadWorkList(),
      loadChannels(),
   ]);
   const failed = results.find((result) => result.status === 'rejected');

   useOverviewStore.setState({
      isUpdating: false,
      failure: failed ? { error: failed.reason } : null,
   });
}

let running: Promise<void> | null = null;

/**
 * Loads the three parts of the home page: the numbers, the work list and the
 * channels. Each is shown as soon as it's there, and one that fails keeps its
 * last values. Never rejects: `useUpdateFailure()` tells. While an update is
 * running, it shares that one.
 */
export function updateOverview(): Promise<void> {
   running ??= update().finally(() => {
      running = null;
   });

   return running;
}
