import type { FullOrder } from '@wae/contract';
import { FULFILLMENT_STATUSES } from '@wae/contract';
import { taskOfFailure, tasksOf } from '../index';
import {
   buyer,
   CHANGED_AT,
   delivery,
   failure,
   item,
   NOW,
   parcel,
   pendingOrder,
   PLACED_AT,
   recordedOrder,
   shipping,
   tracked,
   unlinkedItem,
} from './fixtures';

const kindsOf = (order: FullOrder) =>
   tasksOf(order, NOW).map(({ kind }) => kind);

/** What every task of the fixture's order has in common. */
const ofOrder = {
   id: 'order',
   orderId: 'order',
   buyer: 'Anna Nowak',
   reason: null,
};

/** Its parcel has left, so only recording is left to do. */
const sentOrder = (overrides: Partial<FullOrder> = {}) =>
   pendingOrder({
      fulfillment: shipping('SHIPPED'),
      shipments: [parcel('Mug', 3)],
      ...overrides,
   });

describe('a pending order', () => {
   it.each([
      ['RECEIPT', 'receipt'],
      ['INVOICE', 'invoice'],
   ] as const)('needs its %s and a parcel', (requiredDocumentType, kind) => {
      const work = {
         ...ofOrder,
         items: [{ title: 'Mug', quantity: 3 }],
         waitingSinceAt: PLACED_AT,
      };

      expect(tasksOf(pendingOrder({ requiredDocumentType }), NOW)).toEqual([
         { ...work, kind },
         { ...work, kind: 'send' },
      ]);
   });

   it('lists only items that are left', () => {
      const order = pendingOrder({
         positions: [
            item('Mug', { removedQuantity: 1 }),
            item('Spoon', { removedQuantity: 3 }),
         ],
      });
      const items = [{ title: 'Mug', quantity: 2 }];

      expect(tasksOf(order, NOW)).toMatchObject([
         { kind: 'receipt', items },
         { kind: 'send', items },
      ]);
   });

   it('that isn’t linked also needs its receipt and a parcel', () => {
      const order = pendingOrder({
         positions: [
            item('Mug'),
            unlinkedItem('Spoon', { removedQuantity: 1 }),
            delivery(1000),
         ],
      });
      const items = [
         { title: 'Mug', quantity: 3 },
         { title: 'Spoon', quantity: 2 },
      ];

      expect(tasksOf(order, NOW)).toEqual([
         {
            ...ofOrder,
            kind: 'unlinked',
            items: [{ title: 'Spoon', quantity: 2 }],
            waitingSinceAt: PLACED_AT,
         },
         { ...ofOrder, kind: 'receipt', items, waitingSinceAt: PLACED_AT },
         { ...ofOrder, kind: 'send', items, waitingSinceAt: PLACED_AT },
      ]);
   });

   it('with an unlinked paid delivery', () => {
      const order = sentOrder({
         positions: [item('Mug'), delivery(1000, null)],
      });

      expect(tasksOf(order, NOW)).toMatchObject([
         { kind: 'unlinked', items: [{ title: 'Courier', quantity: 1 }] },
         { kind: 'receipt', items: [{ title: 'Mug', quantity: 3 }] },
      ]);
   });

   it.each([
      ['an unlinked free delivery', [item('Mug'), delivery(0, null)]],
      [
         'an unlinked offer that was removed',
         [item('Mug'), unlinkedItem('Spoon', { removedQuantity: 3 })],
      ],
   ])('with %s needs no link', (_, positions) => {
      expect(tasksOf(sentOrder({ positions }), NOW)).toMatchObject([
         { kind: 'receipt', items: [{ title: 'Mug', quantity: 3 }] },
      ]);
   });

   it('has only items without a parcel to send', () => {
      const order = pendingOrder({
         fulfillment: shipping('PARTIALLY_SHIPPED'),
         shipments: [parcel('Mug', 1)],
      });

      expect(tasksOf(order, NOW)).toMatchObject([
         { kind: 'receipt', items: [{ title: 'Mug', quantity: 3 }] },
         { kind: 'send', items: [{ title: 'Mug', quantity: 2 }] },
      ]);
   });

   it.each<[string, Partial<FullOrder>, Array<string>]>([
      ['on hold', { fulfillment: shipping('SUSPENDED') }, []],
      ['empty', { fulfillment: shipping('CANCELLED') }, []],
      [
         'with an open failure',
         { importFailure: failure() },
         ['receipt', 'send'],
      ],
      [
         'with a dismissed failure',
         { importFailure: failure(NOW) },
         ['receipt', 'send'],
      ],
      ['no longer tracked', { trackedOrder: null }, ['receipt']],
   ])('%s', (_, overrides, kinds) => {
      expect(kindsOf(pendingOrder(overrides))).toEqual(kinds);
      expect(
         kindsOf(
            pendingOrder({ ...overrides, positions: [unlinkedItem('Mug')] }),
         ),
      ).toEqual(kinds.length ? ['unlinked', ...kinds] : []);
   });
});

it.each([
   [
      'a cancelled order',
      pendingOrder({
         status: 'CANCELLED',
         cancelledAt: CHANGED_AT,
         cancelledBy: 'STAFF',
         fulfillment: shipping('CANCELLED'),
      }),
   ],
   [
      'a recorded order with everything sent',
      recordedOrder({
         fulfillment: shipping('SHIPPED'),
         shipments: [parcel('Mug', 3)],
      }),
   ],
   [
      'one whose shipping status is behind its parcels',
      recordedOrder({
         fulfillment: shipping('READY'),
         shipments: [parcel('Mug', 3)],
      }),
   ],
])('there is nothing to do for %s', (_, order) => {
   expect(tasksOf(order, NOW)).toEqual([]);
});

/** One of its three mugs is in a parcel. */
const partlySent = (overrides: Partial<FullOrder> = {}) =>
   recordedOrder({
      fulfillment: shipping('PARTIALLY_SHIPPED'),
      shipments: [parcel('Mug', 1)],
      ...overrides,
   });

describe('a recorded order with items to send', () => {
   it('waits for a parcel since it was placed', () => {
      expect(tasksOf(partlySent(), NOW)).toEqual([
         {
            ...ofOrder,
            kind: 'send',
            items: [{ title: 'Mug', quantity: 2 }],
            waitingSinceAt: PLACED_AT,
         },
      ]);
   });

   it('has all of them to send when its parcel is marked invalid', () => {
      const order = partlySent({ shipments: [parcel('Mug', 1, CHANGED_AT)] });

      expect(tasksOf(order, NOW)).toMatchObject([
         { kind: 'send', items: [{ title: 'Mug', quantity: 3 }] },
      ]);
   });

   it.each<[string, Partial<FullOrder>]>([
      ['on hold', { fulfillment: shipping('SUSPENDED') }],
      ['no longer tracked', { trackedOrder: tracked(CHANGED_AT) }],
      ['tracked until this moment', { trackedOrder: tracked(NOW) }],
      ['without a tracked row', { trackedOrder: null }],
   ])('has no task when it is %s', (_, overrides) => {
      expect(tasksOf(partlySent(overrides), NOW)).toEqual([]);
   });

   it('has a task only while its shipping status leaves room for a parcel', () => {
      expect(
         FULFILLMENT_STATUSES.filter(
            (status) =>
               kindsOf(recordedOrder({ fulfillment: shipping(status) }))
                  .length > 0,
         ),
      ).toEqual(['PENDING', 'PREPARING', 'READY', 'PARTIALLY_SHIPPED']);
   });
});

describe('a recorded order the channel cancelled items of', () => {
   it('needs a refund for them, and a parcel for the rest', () => {
      const order = recordedOrder({
         positions: [item('Mug', { sourceQuantity: 2 }), delivery(1000)],
      });

      expect(tasksOf(order, NOW)).toEqual([
         {
            ...ofOrder,
            kind: 'refund',
            items: [{ title: 'Mug', quantity: 1 }],
            waitingSinceAt: CHANGED_AT,
         },
         {
            ...ofOrder,
            kind: 'send',
            items: [{ title: 'Mug', quantity: 2 }],
            waitingSinceAt: PLACED_AT,
         },
      ]);
   });

   it('needs only a refund when all of them were cancelled', () => {
      const sourceCancelledAt = new Date('2026-12-22T08:00:00Z');
      const order = recordedOrder({
         sourceCancelledAt,
         positions: [item('Mug', { sourceQuantity: 0 }), delivery(1000)],
      });

      expect(tasksOf(order, NOW)).toEqual([
         {
            ...ofOrder,
            kind: 'refund',
            items: [{ title: 'Mug', quantity: 3 }],
            waitingSinceAt: sourceCancelledAt,
         },
      ]);
   });

   it('needs a refund, but no parcel, while it is on hold', () => {
      const order = recordedOrder({
         fulfillment: shipping('SUSPENDED'),
         positions: [item('Mug', { sourceQuantity: 2 }), delivery(1000)],
      });

      expect(kindsOf(order)).toEqual(['refund']);
   });

   it('neither refunds nor sends a cancelled gift', () => {
      const order = recordedOrder({
         positions: [
            item('Mug', { sourceQuantity: 2 }),
            item('Gift', { sourceQuantity: 0, unitPrice: 0 }),
         ],
      });

      expect(tasksOf(order, NOW)).toMatchObject([
         { kind: 'refund', items: [{ title: 'Mug', quantity: 1 }] },
         { kind: 'send', items: [{ title: 'Mug', quantity: 2 }] },
      ]);
   });
});

it.each([
   ['a full name and a company', { companyName: 'Nowak Ltd' }, 'Anna Nowak'],
   [
      'only a company',
      { firstName: null, lastName: null, companyName: 'Nowak Ltd' },
      'Nowak Ltd',
   ],
   [
      'half a name and a company',
      { lastName: null, companyName: 'Nowak Ltd' },
      'Nowak Ltd',
   ],
   ['neither', { firstName: null, lastName: null }, null],
])('names a buyer with %s', (_, contact, name) => {
   expect(
      tasksOf(sentOrder({ buyer: buyer(contact) }), NOW).map((t) => t.buyer),
   ).toEqual([name]);
});

describe('taskOfFailure()', () => {
   it.each([
      ['with', 'order'],
      ['without', null],
   ])('of a failure %s an order', (_, orderId) => {
      expect(taskOfFailure({ ...failure(), orderId })).toEqual({
         id: 'failure',
         kind: 'failure',
         orderId,
         buyer: null,
         items: [],
         reason: 'The total is wrong.',
         waitingSinceAt: PLACED_AT,
      });
   });
});
