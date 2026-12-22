import type { ShippingFacts } from './shipping-status';
import { shippingStatusOf } from './shipping-status';

const DAY = new Date('2026-12-01T00:00:00Z');

const product = (
   id: string,
   { quantity = 1, removed = 0, returned = 0 } = {},
): ShippingFacts['positions'][number] => ({
   id,
   kind: 'PRODUCT',
   quantity,
   removedQuantity: removed,
   returns: returned ? [{ quantity: returned }] : [],
});

const delivery: ShippingFacts['positions'][number] = {
   id: 'delivery',
   kind: 'DELIVERY',
   quantity: 1,
   removedQuantity: 0,
   returns: [],
};

const shipment = (ids: Array<string>, valid = true) => ({
   positions: ids.map((id) => ({ id })),
   trackingNumbers: [{ markedAt: valid ? null : DAY }],
});

const facts = (overrides: Partial<ShippingFacts> = {}): ShippingFacts => ({
   status: 'PENDING',
   fulfillment: { status: 'READY', deliveredAt: null },
   positions: [product('a'), product('b'), delivery],
   shipments: [],
   ...overrides,
});

describe('shippingStatusOf()', () => {
   it.each<[string, Partial<ShippingFacts>, string]>([
      ['nothing handed over: keeps what staff or the channel set', {}, 'READY'],
      [
         'nothing handed over any more: falls back to PENDING',
         { fulfillment: { status: 'SHIPPED', deliveredAt: null } },
         'PENDING',
      ],
      [
         'only marked shipments: as if none',
         { shipments: [shipment(['a', 'b'], false)] },
         'READY',
      ],
      ['a cancelled order', { status: 'CANCELLED' }, 'CANCELLED'],
      [
         'every item removed',
         { positions: [product('a', { removed: 1 }), delivery] },
         'CANCELLED',
      ],
      ['a valid shipment', { shipments: [shipment(['a', 'b'])] }, 'SHIPPED'],
      [
         'one of two valid shipments',
         { shipments: [shipment(['a']), shipment(['b'], false)] },
         'SHIPPED',
      ],
      [
         'part returned',
         {
            shipments: [shipment(['a', 'b'])],
            positions: [product('a', { returned: 1 }), product('b'), delivery],
         },
         'PARTIALLY_RETURNED',
      ],
      [
         'every shipped item returned',
         {
            shipments: [shipment(['a'])],
            positions: [product('a', { quantity: 2, returned: 2 }), delivery],
         },
         'RETURNED',
      ],
      [
         'every shipped item returned, another item still waiting',
         {
            shipments: [shipment(['a'])],
            positions: [product('a', { returned: 1 }), product('b'), delivery],
         },
         'RETURNED',
      ],
      [
         'removed items are not expected back',
         {
            shipments: [shipment(['a'])],
            positions: [
               product('a', { quantity: 3, removed: 1, returned: 2 }),
               delivery,
            ],
         },
         'RETURNED',
      ],
      [
         'delivered without a shipment',
         { fulfillment: { status: 'READY', deliveredAt: DAY } },
         'DELIVERED',
      ],
      [
         'delivered, then a shipment: stays delivered',
         {
            fulfillment: { status: 'DELIVERED', deliveredAt: DAY },
            shipments: [shipment(['a'])],
         },
         'DELIVERED',
      ],
      [
         'delivered, and everything came back',
         {
            fulfillment: { status: 'DELIVERED', deliveredAt: DAY },
            positions: [
               product('a', { returned: 1 }),
               product('b', { returned: 1 }),
               delivery,
            ],
         },
         'RETURNED',
      ],
   ])('%s → %s', (_, overrides, expected) => {
      expect(shippingStatusOf(facts(overrides))).toBe(expected);
   });
});
