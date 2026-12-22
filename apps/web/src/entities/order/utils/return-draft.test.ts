import { item } from './fixtures';
import { maxReturnedQuantity, returnChanges } from './return-draft';

const back = (
   id: string,
   quantity: number,
   day: number,
   refundId: string | null = null,
) => {
   const at = new Date(2026, 11, day);

   return {
      id,
      positionId: 'mug',
      quantity,
      refundId,
      createdAt: at,
      updatedAt: at,
   };
};

const returns = [
   back('refunded', 1, 3, 'refund'),
   back('old', 1, 1),
   back('new', 2, 2),
];

describe('returnChanges()', () => {
   it.each([
      ['changes nothing', 4, [], 0],
      ['records only what is new', 5, [], 1],
      ['undoes the newest first', 2, ['new'], 0],
      ['records again what is left of an undone one', 3, ['new'], 1],
      ['keeps the return of a refund the longest', 1, ['new', 'old'], 0],
      ['undoes all', 0, ['new', 'old', 'refunded'], 0],
   ])('%s', (_, wanted, undone, added) => {
      expect(returnChanges({ returns }, wanted)).toEqual({ undone, added });
   });
});

it('counts recorded returns as items that can come back', () => {
   const position = { quantity: 6, removedQuantity: 1, returns };

   expect(maxReturnedQuantity(item('mug', position))).toBe(5);
});
