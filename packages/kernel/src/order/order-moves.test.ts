import type { OrderMove, OrderState, OrderStatus } from './order-moves';
import { canMoveOrder, isMoveDone, moveBlocker } from './order-moves';

const MOVES: Array<OrderMove> = ['record', 'cancel', 'restore'];

const state = (
   status: OrderStatus,
   overrides: Partial<OrderState> = {},
): OrderState => ({
   status,
   fulfillment: { status: 'READY', deliveredAt: null },
   shipments: [],
   importFailure: null,
   ...overrides,
});

const shipping = (status: 'CANCELLED' | 'SUSPENDED') => ({
   status,
   deliveredAt: null,
});

const parcel = (markedAt: Date | null) => ({
   items: [{ positionId: 'a', channelQuantity: null, staffQuantity: null }],
   trackingNumbers: [{ markedAt }],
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

   it.each<[string, Partial<OrderState>]>([
      ['with a valid parcel', { shipments: [parcel(null)] }],
      [
         'delivered by hand',
         { fulfillment: { status: 'DELIVERED', deliveredAt: new Date() } },
      ],
   ])('records but does not cancel an order %s', (_, overrides) => {
      expect(allowed(state('PENDING', overrides))).toEqual(['record']);
   });

   it('cancels an order whose parcels are all marked invalid', () => {
      const order = state('PENDING', { shipments: [parcel(new Date())] });

      expect(canMoveOrder(order, 'cancel')).toBe(true);
   });

   it('cancels an order whose items were all removed', () => {
      const order = state('PENDING', { fulfillment: shipping('CANCELLED') });

      expect(canMoveOrder(order, 'cancel')).toBe(true);
   });

   it.each<[string, Partial<OrderState>]>([
      ['failed to update', { importFailure: { dismissedAt: null } }],
      ['is suspended', { fulfillment: shipping('SUSPENDED') }],
      ['has no items left', { fulfillment: shipping('CANCELLED') }],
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

describe('moveBlocker()', () => {
   it.each<[string, OrderMove, Partial<OrderState>]>([
      ['outdated', 'record', { importFailure: { dismissedAt: null } }],
      ['empty', 'record', { fulfillment: shipping('CANCELLED') }],
      ['on-hold', 'record', { fulfillment: shipping('SUSPENDED') }],
      ['handed-over', 'cancel', { shipments: [parcel(null)] }],
      ['status', 'restore', {}],
   ])('says that %s keeps it from a %s', (blocker, move, overrides) => {
      expect(moveBlocker(state('PENDING', overrides), move)).toBe(blocker);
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
