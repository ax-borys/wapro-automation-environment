import { returnableQuantity } from '@wae/kernel';
import type { PositionModel } from '../types';

type Counted = Pick<
   PositionModel,
   'quantity' | 'removedQuantity' | 'returns'
>;

/** How many of the position's items are recorded as returned. */
export const returnedQuantity = ({ returns }: Pick<Counted, 'returns'>) =>
   returns.reduce((sum, { quantity }) => sum + quantity, 0);

/** How many could have come back at most, recorded ones included. */
export const maxReturnedQuantity = (position: Counted): number =>
   returnedQuantity(position) + returnableQuantity(position);

/**
 * What to undo and to record, so that `wanted` items are returned. Returns
 * made by staff are undone before the ones a refund made, the newest first.
 */
export function returnChanges(
   { returns }: Pick<Counted, 'returns'>,
   wanted: number,
) {
   const undone: Array<string> = [];
   let left = returnedQuantity({ returns });

   for (const { id, quantity } of returns.toSorted(
      (a, b) =>
         Number(a.refundId !== null) - Number(b.refundId !== null) ||
         b.createdAt.getTime() - a.createdAt.getTime(),
   )) {
      if (left <= wanted) {
         break;
      }

      undone.push(id);
      left -= quantity;
   }

   return { undone, added: wanted - left };
}
