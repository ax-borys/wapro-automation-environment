import type { TrackingFacts } from './tracking';
import { trackingOf } from './tracking';

const H = 60 * 60;
const windows = {
   cancellationWindow: 24 * H,
   retryWindow: 72 * H,
   shippingWindow: 72 * H,
};
const NOT_TRACKED = { tracked: false } as const;
const DAY = new Date('2026-12-01T00:00:00Z');
const plus = (seconds: number) => new Date(DAY.getTime() + seconds * 1000);

const facts = (overrides: Partial<TrackingFacts> = {}): TrackingFacts => ({
   status: 'PENDING',
   cancelledBy: null,
   cancelledAt: null,
   fulfillment: { status: 'READY', shippedAt: null },
   importFailure: null,
   ...overrides,
});

describe('trackingOf()', () => {
   it.each<[string, Partial<TrackingFacts>, ReturnType<typeof trackingOf>]>([
      ['nothing handed over', {}, { tracked: true, until: null }],
      [
         'recorded, not shipped',
         { status: 'RECORDED' },
         { tracked: true, until: null },
      ],
      [
         'shipped',
         { fulfillment: { status: 'SHIPPED', shippedAt: DAY } },
         { tracked: true, until: plus(72 * H) },
      ],
      [
         'partly returned',
         { fulfillment: { status: 'PARTIALLY_RETURNED', shippedAt: DAY } },
         { tracked: true, until: plus(72 * H) },
      ],
      [
         'returned',
         { fulfillment: { status: 'RETURNED', shippedAt: DAY } },
         NOT_TRACKED,
      ],
      [
         'delivered',
         { fulfillment: { status: 'DELIVERED', shippedAt: null } },
         NOT_TRACKED,
      ],
      ['fully refunded', { status: 'REFUNDED' }, NOT_TRACKED],
      [
         'cancelled by staff',
         { status: 'CANCELLED', cancelledBy: 'STAFF', cancelledAt: DAY },
         NOT_TRACKED,
      ],
      [
         'cancelled by the channel',
         { status: 'CANCELLED', cancelledBy: 'CHANNEL', cancelledAt: DAY },
         { tracked: true, until: plus(24 * H) },
      ],
      [
         'a failure, even when shipped',
         {
            fulfillment: { status: 'SHIPPED', shippedAt: DAY },
            importFailure: { dismissedAt: null, createdAt: DAY },
         },
         { tracked: true, until: plus(72 * H) },
      ],
      [
         'a dismissed failure: the other rules apply',
         {
            status: 'REFUNDED',
            importFailure: { dismissedAt: DAY, createdAt: DAY },
         },
         NOT_TRACKED,
      ],
   ])('%s', (_, overrides, expected) => {
      expect(trackingOf(facts(overrides), windows)).toEqual(expected);
   });

   it('stops at once when the channel cannot take a cancellation back', () => {
      const cancelled = facts({
         status: 'CANCELLED',
         cancelledBy: 'CHANNEL',
         cancelledAt: DAY,
      });

      expect(
         trackingOf(cancelled, { ...windows, cancellationWindow: 0 }),
      ).toEqual(NOT_TRACKED);
   });
});
