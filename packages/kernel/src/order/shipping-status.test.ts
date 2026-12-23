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
   returnedQuantity: returned,
});

const delivery: ShippingFacts['positions'][number] = {
   id: 'delivery',
   kind: 'DELIVERY',
   quantity: 1,
   removedQuantity: 0,
   returnedQuantity: 0,
};

const shipment = (ids: Array<string>, valid = true) => ({
   id: ids.join('+'),
   items: ids.map((positionId) => ({
      positionId,
      channelQuantity: null,
      staffQuantity: null,
   })),
   trackingNumbers: [{ markedAt: valid ? null : DAY }],
});

const shipping = (
   status: ShippingFacts['fulfillment']['status'],
   deliveredAt: Date | null = null,
   channelStatus: ShippingFacts['fulfillment']['channelStatus'] = null,
): ShippingFacts['fulfillment'] => ({ status, deliveredAt, channelStatus });

const emptied = {
   ...shipment([]),
   items: [{ positionId: 'a', channelQuantity: null, staffQuantity: 0 }],
};

const facts = (overrides: Partial<ShippingFacts> = {}): ShippingFacts => ({
   status: 'PENDING',
   fulfillment: shipping('READY', null),
   positions: [product('a'), product('b'), delivery],
   shipments: [],
   ...overrides,
});

describe('shippingStatusOf()', () => {
   it.each<[string, Partial<ShippingFacts>, string]>([
      ['nothing handed over: keeps what staff or the channel set', {}, 'READY'],
      [
         'nothing sent any more: the last status the channel had',
         { fulfillment: shipping('SHIPPED', null, 'READY') },
         'READY',
      ],
      [
         'nothing sent any more, and the channel had none: PENDING',
         { fulfillment: shipping('SHIPPED', null) },
         'PENDING',
      ],
      [
         'nothing sent any more, and the channel had it cancelled: PENDING',
         { fulfillment: shipping('SHIPPED', null, 'CANCELLED') },
         'PENDING',
      ],
      [
         'only marked shipments: as if none',
         { shipments: [shipment(['a', 'b'], false)] },
         'READY',
      ],
      ['a shipment without items', { shipments: [shipment([])] }, 'READY'],
      ['a cancelled order', { status: 'CANCELLED' }, 'CANCELLED'],
      [
         'every item removed',
         { positions: [product('a', { removed: 1 }), delivery] },
         'CANCELLED',
      ],
      ['a valid shipment', { shipments: [shipment(['a', 'b'])] }, 'SHIPPED'],
      ['a shipment staff emptied: as if none', { shipments: [emptied] }, 'READY'],
      [
         'one of two valid shipments',
         { shipments: [shipment(['a']), shipment(['b'], false)] },
         'PARTIALLY_SHIPPED',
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
         'every shipped item returned, another item was never sent',
         {
            shipments: [shipment(['a'])],
            positions: [product('a', { returned: 1 }), product('b'), delivery],
         },
         'PARTIALLY_RETURNED',
      ],
      [
         'a removed item needs no parcel',
         {
            shipments: [shipment(['a'])],
            positions: [product('a'), product('b', { removed: 1 }), delivery],
         },
         'SHIPPED',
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
         { fulfillment: shipping('READY', DAY) },
         'DELIVERED',
      ],
      [
         'delivered, then a shipment: stays delivered',
         {
            fulfillment: shipping('DELIVERED', DAY),
            shipments: [shipment(['a'])],
         },
         'DELIVERED',
      ],
      [
         'delivered, and everything came back',
         {
            fulfillment: shipping('DELIVERED', DAY),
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
