import type { Task } from '@wae/contract';
import { TASK_KINDS } from '@wae/contract';
import { NO_NAME } from '@/entities/order';

/** One order can have several tasks at once, e.g. a receipt and a parcel. */
export const taskKeyOf = ({ kind, id }: Task): string => `${kind}-${id}`;

export type OrderTasks = {
   /** The order's, or the failure's when the order isn't in WAE. */
   id: string;
   /** What staff do first. */
   next: Task;
   others: Array<Task>;
   waitingSinceAt: Date;
};

/** The tasks by order, in the order of each one's first task. */
export function tasksByOrder(tasks: Array<Task>): Array<OrderTasks> {
   const byOrder = Map.groupBy(tasks, ({ orderId, id }) => orderId ?? id);

   return [...byOrder].map(([id, own]) => {
      const [next, ...others] = own.toSorted(
         (a, b) => TASK_KINDS.indexOf(a.kind) - TASK_KINDS.indexOf(b.kind),
      );

      return { id, next, others, waitingSinceAt: own[0].waitingSinceAt };
   });
}

const itemsOf = ({ items }: Task): string =>
   items.map(({ title, quantity }) => `${quantity} × ${title}`).join(', ');

function descriptionOf(task: Task): string {
   switch (task.kind) {
      case 'failure':
         return task.reason ?? '';
      case 'unlinked':
         return `Not linked: ${task.items.map(({ title }) => title).join(', ')}`;
      case 'refund':
         return `Cancelled after recording: ${itemsOf(task)}`;
      default:
         return itemsOf(task);
   }
}

function titleOf({ kind, orderId, buyer }: Task): string {
   if (kind !== 'failure') {
      return buyer ?? NO_NAME;
   }

   return orderId === null ? 'Order not saved yet' : 'Change not saved yet';
}

/** The task in words. */
export const taskTextOf = (task: Task) => ({
   title: titleOf(task),
   description: descriptionOf(task),
});

/**
 * The order in words. Its icons say what it needs, so the text says whose it is
 * and what's in it: that's the last task, the document or the parcel.
 */
export const orderTextOf = ({ next, others }: OrderTasks) =>
   taskTextOf(others.at(-1) ?? next);
