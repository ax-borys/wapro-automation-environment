import type { Task } from '@wae/contract';
import { useMemo } from 'react';
import { useOrdersStore } from '../orders.store';
import { tasksOfWorkList } from '../utils/tasks-of-work-list';
import { useWorkListStore } from '../work-list.store';

/**
 * What staff have to do at the moment, what waits longest first. null = the
 * work list isn't loaded yet.
 */
export function useTasks(now: number): Array<Task> | null {
   const workList = useWorkListStore((s) => s.workList);
   const orders = useOrdersStore((s) => s.orders);

   return useMemo(
      () => workList && tasksOfWorkList(workList, orders, new Date(now)),
      [workList, orders, now],
   );
}
