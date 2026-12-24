import { uniqueBy } from '@wae/lib';
import { nextMoment } from '@/lib/latest';
import { fetchAttention, fetchWorklist } from './api/orders';
import { saveLoaded } from './load-orders';
import { latestOrders } from './orders.store';
import {
   dismissedFailures,
   finishedSince,
   useWorkListStore,
} from './work-list.store';

async function load(): Promise<void> {
   const askedAt = nextMoment();
   const loadedAt = new Date();
   const [worklist, { toRefund, failures }] = await Promise.all([
      fetchWorklist(finishedSince()),
      fetchAttention(),
   ]);
   const dismissed = dismissedFailures.changedSince(askedAt);

   saveLoaded(
      uniqueBy([...worklist, ...toRefund], ({ id }) => id),
      askedAt,
   );

   useWorkListStore.getState().setWorkList(
      {
         orderIds: worklist.map(({ id }) => id),
         toRefundIds: toRefund.map(({ id }) => id),
         failures: failures.filter(({ id }) => !dismissed.includes(id)),
      },
      latestOrders.changedSince(askedAt),
      loadedAt,
   );
}

let running: Promise<void> | null = null;
/** The load that starts as soon as the running one is over. */
let next: Promise<void> | null = null;

function start(): Promise<void> {
   const run = load();
   const end = () => {
      running = null;
   };

   running = run;
   run.then(end, end);

   return run;
}

/**
 * Loads the work list for a page that opens, or shares a load that's already
 * running. When it fails, the lists stay as they were.
 */
export const loadWorkList = (): Promise<void> => running ?? start();

/**
 * Loads the work list to show something that just happened, e.g. a sync. A load
 * that's already running may have missed it, so this one starts after that,
 * also when that one fails. Callers that wait share one load.
 */
export function reloadWorkList(): Promise<void> {
   if (!running) {
      return start();
   }

   const startNext = () => {
      next = null;

      return start();
   };

   next ??= running.then(startNext, startNext);

   return next;
}
