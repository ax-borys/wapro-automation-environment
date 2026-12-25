import { ORDER_STATUSES, RECORDED_STATUSES } from '@wae/contract';
import type { Order } from '@wae/contract';
import {
   canChannelRestore,
   cancellationsAfterRestoring,
   followCancellations,
   isCancelledAfterShipping,
   isCancelledAndRefunded,
   isNothingLeft,
} from './channel-cancellation';
import { delivery, item, recordedOrder } from './fixtures';

const cancelledAt = new Date('2026-12-20T10:00:00Z');
const at = (seconds: number) =>
   new Date(cancelledAt.getTime() + seconds * 1000);
const byChannel = { cancelledAt, cancelledBy: 'CHANNEL' as const };

describe('canChannelRestore()', () => {
   it('is true until the window ends', () => {
      const channel = { cancellationWindow: 60 };

      expect(canChannelRestore(byChannel, channel, at(59))).toBe(true);
      expect(canChannelRestore(byChannel, channel, at(60))).toBe(false);
   });

   it('is always true when the window never ends', () => {
      const channel = { cancellationWindow: -1 };

      expect(canChannelRestore(byChannel, channel, at(1e9))).toBe(true);
   });

   it('is false without a window', () => {
      expect(
         canChannelRestore(byChannel, { cancellationWindow: 0 }, at(0)),
      ).toBe(false);
   });

   it('is false for what staff cancelled', () => {
      const byStaff = { cancelledAt, cancelledBy: 'STAFF' as const };

      expect(
         canChannelRestore(byStaff, { cancellationWindow: 60 }, at(0)),
      ).toBe(false);
   });
});

type State = Order['buyerCancellation'];
type CancellationFacts = Parameters<typeof followCancellations>[0];

const STATES: Array<State> = [null, 'OPEN', 'COUNTED', 'OVERRULED'];

const parcel = {
   items: [{ positionId: 'a', channelQuantity: null, staffQuantity: null }],
   trackingNumbers: [{ markedAt: null }],
};

const order = (
   status: Order['status'],
   isShipped: boolean,
   buyerCancellation: State = null,
   sellerCancellation: State = null,
): CancellationFacts => ({
   status,
   buyerCancellation,
   sellerCancellation,
   fulfillment: { deliveredAt: null },
   shipments: isShipped ? [parcel] : [],
});

describe('isCancelledAfterShipping()', () => {
   const cases = ORDER_STATUSES.flatMap((status) =>
      [true, false].flatMap((isShipped) =>
         STATES.map((state) => ({ status, isShipped, state })),
      ),
   );

   it.each(cases)(
      '$status, shipped: $isShipped, $state',
      ({ status, isShipped, state }) => {
         const expected = status === 'PENDING' && isShipped && state === 'OPEN';

         expect(isCancelledAfterShipping(order(status, isShipped, state))).toBe(
            expected,
         );
         expect(
            isCancelledAfterShipping(order(status, isShipped, null, state)),
         ).toBe(expected);
      },
   );

   it('is true while one of the two is open', () => {
      expect(
         isCancelledAfterShipping(order('PENDING', true, 'OVERRULED', 'OPEN')),
      ).toBe(true);
   });
});

/** Three mugs, recorded and refunded before they were sent. */
const refunded = (
   overrides: Parameters<typeof recordedOrder>[0] = {},
   mug: Parameters<typeof item>[1] = {},
) =>
   recordedOrder({
      status: 'REFUNDED',
      buyerCancellation: 'OPEN',
      ...overrides,
      positions: [
         item('Mug', { sourceQuantity: 0, ...mug }),
         delivery(1000),
      ],
   });

/** Their refund took them out of the order. */
const removed = (order: ReturnType<typeof refunded>) => ({
   ...order,
   positions: order.positions.map((p) =>
      p.kind === 'PRODUCT' ? { ...p, removedQuantity: 3 } : p,
   ),
});

describe('isCancelledAndRefunded()', () => {
   it.each([
      ['the buyer', {}],
      ['the seller', { buyerCancellation: null, sellerCancellation: 'OPEN' }],
   ] as const)('is true when %s cancelled it', (_, cancelled) => {
      expect(isCancelledAndRefunded(removed(refunded(cancelled)))).toBe(true);
   });

   it.each([null, 'COUNTED', 'OVERRULED'] as const)(
      'is false when the cancellation is %s',
      (buyerCancellation) => {
         expect(
            isCancelledAndRefunded(removed(refunded({ buyerCancellation }))),
         ).toBe(false);
      },
   );

   it('is false while a refund is needed: that notice says why', () => {
      expect(isCancelledAndRefunded(refunded({ status: 'RECORDED' }))).toBe(
         false,
      );
   });

   it('is false when the items were sent and came back', () => {
      expect(isCancelledAndRefunded(refunded({}, { returnedQuantity: 3 }))).toBe(
         false,
      );
   });

   it('is false before recording', () => {
      expect(
         isCancelledAndRefunded(removed(refunded({ status: 'PENDING' }))),
      ).toBe(false);
   });
});

describe('followCancellations()', () => {
   /** What the cancellation becomes. CANCELS = the order is cancelled too. */
   type Outcome = 'CANCELS' | 'DECIDE' | State;

   const table: Array<
      [string, Order['status'], boolean, Record<string, Outcome>]
   > = [
      [
         'pending, nothing handed over',
         'PENDING',
         false,
         {
            null: 'CANCELS',
            OPEN: 'CANCELS',
            COUNTED: 'COUNTED',
            OVERRULED: 'OVERRULED',
         },
      ],
      [
         'pending, something handed over',
         'PENDING',
         true,
         {
            null: 'DECIDE',
            OPEN: 'OPEN',
            COUNTED: 'COUNTED',
            OVERRULED: 'OVERRULED',
         },
      ],
      ...RECORDED_STATUSES.flatMap((status) =>
         [true, false].map(
            (isShipped): (typeof table)[number] => [
               `${status}, shipped: ${isShipped}`,
               status,
               isShipped,
               {
                  null: 'DECIDE',
                  OPEN: 'OPEN',
                  COUNTED: 'COUNTED',
                  OVERRULED: 'OVERRULED',
               },
            ],
         ),
      ),
      [
         'cancelled',
         'CANCELLED',
         false,
         {
            null: 'COUNTED',
            OPEN: 'COUNTED',
            COUNTED: 'COUNTED',
            OVERRULED: 'COUNTED',
         },
      ],
   ];

   describe.each(table)('%s', (_, status, isShipped, outcomes) => {
      it.each(STATES)('was %s', (state) => {
         const outcome = outcomes[String(state)];
         const next =
            outcome === 'CANCELS'
               ? 'COUNTED'
               : outcome === 'DECIDE'
                 ? 'OPEN'
                 : outcome;
         const rest = {
            cancelsOrder: outcome === 'CANCELS',
            needsDecision: outcome === 'DECIDE',
         };

         expect(
            followCancellations(order(status, isShipped, state), {
               byBuyer: true,
               bySeller: false,
            }),
         ).toEqual({
            buyerCancellation: next,
            sellerCancellation: null,
            ...rest,
         });
         expect(
            followCancellations(order(status, isShipped, null, state), {
               byBuyer: false,
               bySeller: true,
            }),
         ).toEqual({
            buyerCancellation: null,
            sellerCancellation: next,
            ...rest,
         });
      });

      it.each(STATES)('was %s, and is no longer shown', (state) => {
         expect(
            followCancellations(order(status, isShipped, state, state), {
               byBuyer: false,
               bySeller: false,
            }),
         ).toEqual({
            buyerCancellation: null,
            sellerCancellation: null,
            cancelsOrder: false,
            needsDecision: false,
         });
      });
   });

   const shown = { byBuyer: true, bySeller: true };

   it.each<[State, State]>([
      ['OVERRULED', 'OPEN'],
      ['COUNTED', 'COUNTED'],
      ['OPEN', 'OPEN'],
   ])('turns the other one from %s to %s for a new decision', (from, to) => {
      expect(
         followCancellations(order('PENDING', true, null, from), shown),
      ).toMatchObject({
         buyerCancellation: 'OPEN',
         sellerCancellation: to,
         needsDecision: true,
      });
      expect(
         followCancellations(order('RECORDED', false, from, null), shown),
      ).toMatchObject({
         buyerCancellation: to,
         sellerCancellation: 'OPEN',
         needsDecision: true,
      });
   });

   it('counts the other one too when the order is cancelled', () => {
      expect(
         followCancellations(order('PENDING', false, 'OVERRULED', null), shown),
      ).toMatchObject({
         buyerCancellation: 'COUNTED',
         sellerCancellation: 'COUNTED',
         cancelsOrder: true,
      });
   });
});

describe('isNothingLeft()', () => {
   it.each<[State, boolean]>([
      [null, false],
      ['OPEN', true],
      ['COUNTED', false],
      ['OVERRULED', true],
   ])('%s: %s', (state, expected) => {
      expect(
         isNothingLeft({ buyerCancellation: state, sellerCancellation: null }),
      ).toBe(expected);
      expect(
         isNothingLeft({
            buyerCancellation: 'COUNTED',
            sellerCancellation: state,
         }),
      ).toBe(expected);
   });
});

describe('cancellationsAfterRestoring()', () => {
   const gone = {
      kind: 'PRODUCT' as const,
      sourceQuantity: 0,
      restoredQuantity: 0,
   };
   const kept = { ...gone, restoredQuantity: 1 };
   const onChannel = { ...gone, sourceQuantity: 1 };
   const unknown = { ...gone, sourceQuantity: null };
   const delivery = {
      kind: 'DELIVERY' as const,
      sourceQuantity: null,
      restoredQuantity: 0,
   };

   it.each<[string, Array<typeof gone | typeof unknown>, State, State]>([
      ['one restored', [kept, gone], 'OPEN', 'OVERRULED'],
      ['one restored', [kept, gone], 'COUNTED', 'OVERRULED'],
      ['one restored', [kept, gone], 'OVERRULED', 'OVERRULED'],
      ['one restored', [kept, gone], null, null],
      ['none restored', [gone, gone], 'OVERRULED', 'OPEN'],
      ['none restored', [gone, gone], 'OPEN', 'OPEN'],
      ['none restored', [gone, gone], 'COUNTED', 'COUNTED'],
      ['none restored', [gone, gone], null, null],
      ['some still on the channel', [kept, onChannel], 'COUNTED', 'COUNTED'],
      ['nobody knows what is left', [kept, unknown], 'COUNTED', 'COUNTED'],
   ])('%s: %#, %s', (_, products, from, to) => {
      expect(
         cancellationsAfterRestoring({
            buyerCancellation: from,
            sellerCancellation: null,
            positions: [...products, delivery],
         }),
      ).toEqual({ buyerCancellation: to, sellerCancellation: null });
      expect(
         cancellationsAfterRestoring({
            buyerCancellation: null,
            sellerCancellation: from,
            positions: [...products, delivery],
         }),
      ).toEqual({ buyerCancellation: null, sellerCancellation: to });
   });
});
