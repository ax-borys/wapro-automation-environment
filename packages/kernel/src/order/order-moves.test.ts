import type { OrderMove, OrderState, OrderStatus } from './order-moves';
import { canMoveOrder, isMoveDone } from './order-moves';

const MOVES: Array<OrderMove> = ['record', 'cancel', 'restore'];

const state = (
   status: OrderStatus,
   overrides: Partial<OrderState> = {},
): OrderState => ({
   status,
   fulfillment: { status: 'READY' },
   importFailure: null,
   ...overrides,
});

const allowed = (order: OrderState) =>
   MOVES.filter((move) => canMoveOrder(order, move));

describe('canMoveOrder()', () => {
   it.each<[OrderStatus, Array<OrderMove>]>([
      ['PENDING', ['record', 'cancel']],
      ['RECORDED', []],
      ['PARTIALLY_REFUNDED', []],
      ['REFUNDED', []],
      ['CANCELLED', ['restore']],
   ])('allows only the right moves from %s', (status, moves) => {
      expect(allowed(state(status))).toEqual(moves);
   });

   it.each(['SHIPPED', 'PARTIALLY_RETURNED', 'RETURNED', 'DELIVERED'] as const)(
      'records but does not cancel a %s order',
      (status) => {
         const order = state('PENDING', { fulfillment: { status } });

         expect(allowed(order)).toEqual(['record']);
      },
   );

   it('cancels an order whose items were all removed', () => {
      const order = state('PENDING', { fulfillment: { status: 'CANCELLED' } });

      expect(canMoveOrder(order, 'cancel')).toBe(true);
   });

   it.each<[string, Partial<OrderState>]>([
      ['failed to update', { importFailure: { dismissedAt: null } }],
      ['is suspended', { fulfillment: { status: 'SUSPENDED' } }],
      ['has no items left', { fulfillment: { status: 'CANCELLED' } }],
   ])('only cancels an order that %s', (_, overrides) => {
      expect(allowed(state('PENDING', overrides))).toEqual(['cancel']);
   });

   it('records an order whose failure staff dismissed', () => {
      expect(
         canMoveOrder(
            state('PENDING', { importFailure: { dismissedAt: new Date() } }),
            'record',
         ),
      ).toBe(true);
   });
});

describe('isMoveDone()', () => {
   it('knows an order that already made the move', () => {
      expect(isMoveDone('RECORDED', 'record')).toBe(true);
      expect(isMoveDone('REFUNDED', 'record')).toBe(true);
      expect(isMoveDone('CANCELLED', 'cancel')).toBe(true);
      expect(isMoveDone('PENDING', 'restore')).toBe(true);
      expect(isMoveDone('PENDING', 'record')).toBe(false);
      expect(isMoveDone('RECORDED', 'cancel')).toBe(false);
   });
});
