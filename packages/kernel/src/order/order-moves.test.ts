import type { OrderMove, OrderStatus } from './order-moves';
import { canMoveOrder } from './order-moves';

describe('canMoveOrder()', () => {
   it.each<[OrderStatus, Array<OrderMove>]>([
      ['PENDING', ['record', 'cancel']],
      ['RECORDED', []],
      ['CANCELLED', ['restore']],
   ])('allows only the right moves from %s', (status, allowed) => {
      const moves: Array<OrderMove> = ['record', 'cancel', 'restore'];

      expect(
         moves.filter((move) =>
            canMoveOrder({ status, attentionReason: null }, move),
         ),
      ).toEqual(allowed);
   });

   it('refuses to record an order that needs attention, but lets it be cancelled', () => {
      const order = {
         status: 'PENDING',
         attentionReason: 'CHANGED_AFTER_RECORDING',
      } as const;

      expect(canMoveOrder(order, 'record')).toBe(false);
      expect(canMoveOrder(order, 'cancel')).toBe(true);
   });
});
