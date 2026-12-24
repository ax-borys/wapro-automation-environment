import { getAnalytics } from '@wae/analytics';
import { getChannels } from '@wae/channel';
import type { Overview, Task } from '@wae/contract';
import type { Tx } from '@wae/db';
import { tasksOf } from '@wae/kernel';
import { uniqueBy } from '@wae/lib';
import type { OpenImportFailure } from '@wae/order';
import {
   getImportFailures,
   getOrdersToRefund,
   getWorklist,
} from '@wae/order';

const taskOfFailure = ({
   id,
   orderId,
   reason,
   createdAt,
}: OpenImportFailure): Task => ({
   id,
   kind: 'failure',
   orderId,
   buyer: null,
   items: [],
   reason,
   waitingSinceAt: createdAt,
});

/** The work that waits for staff, the longest waiting first. */
async function getTasks(tx: Tx, at: Date): Promise<Array<Task>> {
   const failures = await getImportFailures(tx);
   const orders = uniqueBy(
      [
         ...(await getWorklist(tx, { finishedSince: at })),
         ...(await getOrdersToRefund(tx)),
      ],
      ({ id }) => id,
   );

   return [
      ...failures.map((failure) => taskOfFailure(failure)),
      ...orders.flatMap((order) => tasksOf(order, at)),
   ].sort((a, b) => a.waitingSinceAt.getTime() - b.waitingSinceAt.getTime());
}

/** Everything the home page shows, as it is at the moment. */
export async function getOverview(tx: Tx, at: Date): Promise<Overview> {
   const channels = await getChannels(tx);

   return {
      ...(await getAnalytics(tx, { at })),
      calculatedAt: at,
      channels: channels.map(
         ({ id, name, lastSyncedAt, createdAt, disabledAt }) => ({
            id,
            name,
            lastSyncedAt,
            createdAt,
            disabledAt,
         }),
      ),
      tasks: await getTasks(tx, at),
   };
}
