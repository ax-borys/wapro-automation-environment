import { fullOrder, orderModel } from './fixtures';
import { mergeOrders } from './sort-orders';

const order = (id: string, day: number, isRecorded = false) =>
   orderModel(
      fullOrder({
         id,
         status: isRecorded ? 'RECORDED' : 'PENDING',
         placedAt: new Date(2026, 11, day),
      }),
   );

const idsOf = (...args: Parameters<typeof mergeOrders>) =>
   mergeOrders(...args).map(({ id }) => id);

describe('mergeOrders()', () => {
   it('starts with pending orders, the oldest first', () => {
      expect(
         idsOf([], [order('done', 1, true), order('new', 3), order('old', 2)]),
      ).toEqual(['old', 'new', 'done']);
   });

   it('keeps an order in its place once it is recorded', () => {
      expect(
         idsOf(['a', 'b'], [order('b', 2), order('a', 1, true)]),
      ).toEqual(['a', 'b']);
   });

   it('adds new orders after the last pending one', () => {
      expect(
         idsOf(
            ['a', 'b', 'done'],
            [
               order('done', 1, true),
               order('late', 5),
               order('early', 4),
               order('b', 2),
               order('a', 1, true),
            ],
         ),
      ).toEqual(['a', 'b', 'early', 'late', 'done']);
   });

   it('drops orders that are no longer loaded', () => {
      expect(idsOf(['gone', 'a'], [order('a', 1)])).toEqual(['a']);
   });
});
