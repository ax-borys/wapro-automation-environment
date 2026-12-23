import type { TrackingFacts } from './tracking';
import {
   dismissalOf,
   isCopyFinal,
   isTracked,
   trackingOf,
} from './tracking';

const H = 60 * 60;
const windows = { cancellationWindow: 24 * H, shippingWindow: 72 * H };
const NOT_TRACKED = { tracked: false } as const;
const ALWAYS = { tracked: true, until: null } as const;
const DAY = new Date('2026-12-01T00:00:00Z');
const plus = (seconds: number) => new Date(DAY.getTime() + seconds * 1000);

const item = (id: string, removedQuantity = 0) => ({
   id,
   kind: 'PRODUCT' as const,
   quantity: 1,
   removedQuantity,
   returnedQuantity: 0,
});

const parcel = (
   ids: Array<string>,
   createdAt = DAY,
   markedAt: Date | null = null,
) => ({
   createdAt,
   id: ids.join('+'),
   items: ids.map((positionId) => ({
      positionId,
      channelQuantity: null,
      staffQuantity: null,
   })),
   trackingNumbers: [{ markedAt }],
});

const facts = (overrides: Partial<TrackingFacts> = {}): TrackingFacts => ({
   status: 'PENDING',
   cancelledBy: null,
   cancelledAt: null,
   fulfillment: { status: 'READY', shippedAt: null, deliveredAt: null },
   positions: [item('mug'), item('cup')],
   shipments: [],
   importFailure: null,
   trackedOrder: null,
   ...overrides,
});

const shipped = {
   fulfillment: { status: 'SHIPPED', shippedAt: DAY, deliveredAt: null },
   shipments: [parcel(['mug', 'cup'])],
} satisfies Partial<TrackingFacts>;
const cancelled = {
   status: 'CANCELLED',
   cancelledBy: 'CHANNEL',
   cancelledAt: DAY,
} satisfies Partial<TrackingFacts>;
const own = (window: number) => ({ trackedOrder: { window } });

describe('trackingOf()', () => {
   it.each<[string, Partial<TrackingFacts>, ReturnType<typeof trackingOf>]>([
      ['nothing handed over', {}, ALWAYS],
      ['recorded, not shipped', { status: 'RECORDED' }, ALWAYS],
      [
         'recorded, and refunded before it was sent',
         {
            status: 'PARTIALLY_REFUNDED',
            fulfillment: {
               status: 'CANCELLED',
               shippedAt: null,
               deliveredAt: null,
            },
         },
         NOT_TRACKED,
      ],
      ['shipped', shipped, { tracked: true, until: plus(72 * H) }],
      [
         'an item without a parcel',
         { ...shipped, shipments: [parcel(['mug'])] },
         ALWAYS,
      ],
      [
         'an item whose parcel is marked',
         { ...shipped, shipments: [parcel(['mug']), parcel(['cup'], DAY, DAY)] },
         ALWAYS,
      ],
      [
         'a removed item needs no parcel',
         {
            ...shipped,
            positions: [item('mug'), item('cup', 1)],
            shipments: [parcel(['mug'])],
         },
         { tracked: true, until: plus(72 * H) },
      ],
      [
         'the last parcel starts the window',
         {
            ...shipped,
            shipments: [parcel(['mug']), parcel(['cup'], plus(100 * H))],
         },
         { tracked: true, until: plus(172 * H) },
      ],
      [
         'partly returned',
         {
            ...shipped,
            fulfillment: { status: 'PARTIALLY_RETURNED', shippedAt: DAY, deliveredAt: null },
         },
         { tracked: true, until: plus(72 * H) },
      ],
      [
         'returned',
         { fulfillment: { status: 'RETURNED', shippedAt: DAY, deliveredAt: null } },
         NOT_TRACKED,
      ],
      [
         'delivered',
         { fulfillment: {
               status: 'DELIVERED',
               shippedAt: null,
               deliveredAt: DAY,
            } },
         NOT_TRACKED,
      ],
      [
         'refunded, but staff still send an item',
         { status: 'REFUNDED' },
         ALWAYS,
      ],
      [
         'refunded, with nothing left to send',
         {
            status: 'REFUNDED',
            fulfillment: {
               status: 'CANCELLED',
               shippedAt: null,
               deliveredAt: null,
            },
         },
         NOT_TRACKED,
      ],
      [
         'cancelled by staff',
         { ...cancelled, cancelledBy: 'STAFF' },
         NOT_TRACKED,
      ],
      [
         'cancelled by the channel',
         cancelled,
         { tracked: true, until: plus(24 * H) },
      ],
      [
         'a failed update, even when shipped long ago',
         { ...shipped, importFailure: { dismissedAt: null } },
         ALWAYS,
      ],
      [
         'a dismissed failure: the other rules apply',
         { ...shipped, importFailure: { dismissedAt: DAY } },
         { tracked: true, until: plus(72 * H) },
      ],
      ['turned off by staff', own(0), NOT_TRACKED],
      [
         'turned off by staff, even when its update fails',
         { ...own(0), importFailure: { dismissedAt: null } },
         NOT_TRACKED,
      ],
      ['always, by staff', { ...own(-1), status: 'REFUNDED' }, ALWAYS],
      ['an own window, before shipping', own(H), ALWAYS],
      [
         'an own window, after shipping',
         { ...shipped, ...own(H) },
         { tracked: true, until: plus(H) },
      ],
      [
         "an own window doesn't change the cancellation's",
         { ...cancelled, ...own(H) },
         { tracked: true, until: plus(24 * H) },
      ],
   ])('%s', (_, overrides, expected) => {
      expect(trackingOf(facts(overrides), windows)).toEqual(expected);
   });

   it.each([
      ['0: over at once', 0, DAY],
      ['-1: never over', -1, null],
   ])('a channel window of %s', (_, window, until) => {
      const both = { cancellationWindow: window, shippingWindow: window };

      expect(trackingOf(facts(shipped), both)).toEqual({ tracked: true, until });
      expect(trackingOf(facts(cancelled), both)).toEqual({
         tracked: true,
         until,
      });
   });
});

describe('isTracked()', () => {
   it.each([
      ['no row', null, false],
      ['no end', { until: null }, true],
      ['ends later', { until: plus(H) }, true],
      ['ended now', { until: DAY }, false],
   ])('%s', (_, row, expected) => {
      expect(isTracked(row, DAY)).toBe(expected);
   });
});

describe('isCopyFinal()', () => {
   it.each([
      ['pending', 'PENDING', null, false],
      ['with a failed update', 'PENDING', { dismissedAt: null }, false],
      ['with a dismissed one', 'PENDING', { dismissedAt: DAY }, true],
      ['recorded', 'RECORDED', null, true],
   ] as const)('%s', (_, status, importFailure, expected) => {
      expect(isCopyFinal({ status, importFailure })).toBe(expected);
   });
});

describe('dismissalOf()', () => {
   it.each([
      ["the channel's window", null, 24 * H, plus(24 * H)],
      ['its own window', H, 24 * H, plus(H)],
      ['never, by staff', -1, 24 * H, null],
      ['never, by the channel', null, -1, null],
   ])('%s', (_, dismissWindow, retryWindow, expected) => {
      expect(
         dismissalOf({ createdAt: DAY, dismissWindow }, { retryWindow }),
      ).toEqual(expected);
   });
});
