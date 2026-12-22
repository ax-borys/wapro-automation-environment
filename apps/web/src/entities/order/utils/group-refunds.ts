import type { FullOrder } from '@wae/contract';

type Refund = FullOrder['refunds'][number];

/** Rows of one request are written within milliseconds of each other. */
const SAME_REQUEST_MS = 1000;

/** The refunds as staff made them: rows saved together, the oldest first. */
export function groupRefunds(refunds: Array<Refund>): Array<Array<Refund>> {
   const groups: Array<Array<Refund>> = [];

   for (const refund of refunds.toSorted(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
   )) {
      const group = groups.at(-1);
      const previous = group?.at(-1);

      if (
         group &&
         previous &&
         refund.createdAt.getTime() - previous.createdAt.getTime() <
            SAME_REQUEST_MS
      ) {
         group.push(refund);
      } else {
         groups.push([refund]);
      }
   }

   return groups;
}
