import { parseChannelOrders } from './parse-channel-orders';

const sourceUpdatedAt = new Date('2026-12-01T10:00:00Z');

/** A recorded order whose total no longer matches: frozen data. */
const recordedOrder = {
   externalId: 'order-1',
   sourceUpdatedAt,
   cancelledAt: null,
   total: -1,
   positions: [{ externalId: 'line-1', quantity: 1, unitPrice: 'broken' }],
   shipments: [
      {
         externalId: 'parcel',
         trackingNumbers: [{ number: 'TRACK1', carrier: 'INPOST' }],
         positions: [{ externalId: 'line-1', quantity: null }],
      },
   ],
   fulfillmentStatus: null,
};

describe('parseChannelOrders()', () => {
   it('reports a broken order with its date, to fetch it again', () => {
      const broken = { externalId: 'order-1', sourceUpdatedAt };

      expect(parseChannelOrders([broken])).toEqual({
         orders: [],
         recordedOrders: [],
         failures: [
            {
               externalId: 'order-1',
               sourceUpdatedAt,
               cancelled: false,
               reason: expect.stringContaining('placedAt'),
               recordedOrder: null,
            },
         ],
      });
   });

   it('refuses an order without items that is not cancelled', () => {
      const empty = { ...recordedOrder, positions: [], shipments: [] };
      const parse = (overrides = {}) =>
         parseChannelOrders([{ ...empty, ...overrides }], new Set(['order-1']));

      expect(parse().failures).toMatchObject([
         { reason: 'An order without items must be cancelled' },
      ]);
      expect(parse({ cancelledAt: sourceUpdatedAt }).failures).toEqual([]);
      expect(parse({ fulfillmentStatus: 'CANCELLED' }).failures).toEqual([]);
   });

   it('checks a recorded order only for what WAE still uses', () => {
      const result = parseChannelOrders([recordedOrder], new Set(['order-1']));

      expect(result.failures).toEqual([]);
      expect(result.recordedOrders).toEqual([
         {
            externalId: 'order-1',
            sourceUpdatedAt,
            cancelledAt: null,
            positions: [{ externalId: 'line-1', quantity: 1 }],
            shipments: recordedOrder.shipments,
            fulfillmentStatus: null,
         },
      ]);
   });

   it('gives what still counts of an order that fails the full check', () => {
      expect(parseChannelOrders([recordedOrder])).toMatchObject({
         orders: [],
         recordedOrders: [],
         failures: [
            {
               externalId: 'order-1',
               recordedOrder: { shipments: recordedOrder.shipments },
            },
         ],
      });
   });

   it('fails a recorded order whose shipment holds a strange item', () => {
      const strange = {
         ...recordedOrder,
         shipments: [
            {
               ...recordedOrder.shipments[0],
               positions: [{ externalId: 'other', quantity: 1 }],
            },
         ],
      };

      const { failures } = parseChannelOrders([strange], new Set(['order-1']));

      expect(failures).toEqual([
         expect.objectContaining({
            reason: expect.stringContaining('positions of the order'),
         }),
      ]);
   });

   it('throws for an order without an id or a date', () => {
      expect(() => parseChannelOrders([{ externalId: 'order-1' }])).toThrow();
   });
});
