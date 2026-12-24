import type { Task } from '@wae/contract';
import { taskOfFailure, tasksOf } from '@wae/kernel';
import type { OrderModel } from '../types';
import type { WorkList } from '../work-list.store';

/**
 * Everything staff have to do, what waits longest first. An order on both lists
 * counts once, and one that was finished here has nothing left to do, although
 * it stays on its list until the next load.
 */
export const tasksOfWorkList = (
   { orderIds, toRefundIds, failures }: WorkList,
   orders: Record<OrderModel['id'], OrderModel>,
   now: Date,
): Array<Task> =>
   [
      ...failures.map((failure) => taskOfFailure(failure)),
      ...[...new Set([...orderIds, ...toRefundIds])].flatMap((id) =>
         tasksOf(orders[id].original, now),
      ),
   ].toSorted(
      (a, b) => a.waitingSinceAt.getTime() - b.waitingSinceAt.getTime(),
   );
