import type { ParcelFacts, SendingFacts } from './parcels';
import {
   hasReturnedItems,
   isEverythingSent,
   itemsOf,
   parcelProblem,
   sentQuantity,
} from './parcels';

const DAY = new Date('2026-12-01T00:00:00Z');

const mugs = {
   id: 'mug',
   kind: 'PRODUCT' as const,
   quantity: 3,
   removedQuantity: 0,
};

/** A parcel with mugs: null = the channel gives no count. */
const parcel = (
   id: string,
   channelQuantity: number | null,
   { staff = null, marked = false }: { staff?: number | null; marked?: boolean } = {},
): ParcelFacts['shipments'][number] => ({
   id,
   items: [{ positionId: 'mug', channelQuantity, staffQuantity: staff }],
   trackingNumbers: [{ markedAt: marked ? DAY : null }],
});

const facts = (
   shipments: ParcelFacts['shipments'],
   position = mugs,
): SendingFacts => ({ fulfillment: null, positions: [position], shipments });

const counts = (order: SendingFacts) =>
   order.shipments.map((s) => itemsOf(order, s).map((i) => i.quantity));

describe('itemsOf()', () => {
   it.each([
      ['one parcel has them all', [parcel('a', null)], [[3]]],
      [
         'two share them, the older one first',
         [parcel('a', null), parcel('b', null)],
         [[2], [1]],
      ],
      [
         'by age, in whatever order they are loaded',
         [parcel('b', null), parcel('a', null)],
         [[1], [2]],
      ],
      [
         'a marked one gives its share back',
         [parcel('a', null, { marked: true }), parcel('b', null)],
         [[null], [3]],
      ],
      [
         'at least one each',
         ['a', 'b', 'c', 'd'].map((id) => parcel(id, null)),
         [[1], [1], [1], [1]],
      ],
      [
         "staff's count is taken off first",
         [parcel('a', null, { staff: 1 }), parcel('b', null)],
         [[1], [2]],
      ],
      [
         "the channel's own counts are used as they are",
         [parcel('a', 3), parcel('b', 3)],
         [[3], [3]],
      ],
      [
         'nothing where staff or the channel say 0',
         [parcel('a', null, { staff: 0 }), parcel('b', 0)],
         [[], []],
      ],
   ])('%s', (_, shipments, expected) => {
      expect(counts(facts(shipments))).toEqual(expected);
   });

   it('leaves removed items out of the split', () => {
      const order = facts([parcel('a', null)], { ...mugs, removedQuantity: 1 });

      expect(counts(order)).toEqual([[2]]);
      expect(
         counts(facts([parcel('a', null)], { ...mugs, removedQuantity: 3 })),
      ).toEqual([[]]);
   });
});

describe('sentQuantity() and isEverythingSent()', () => {
   it.each([
      ['nothing', [], 0],
      ['a marked parcel', [parcel('a', 3, { marked: true })], 0],
      ['some', [parcel('a', 2)], 2],
      ['the same items in two parcels', [parcel('a', 3), parcel('b', 3)], 3],
      ['two parts', [parcel('a', 1), parcel('b', 2)], 3],
      ['no counts', [parcel('a', null), parcel('b', null)], 3],
   ])('%s', (_, shipments, sent) => {
      expect(sentQuantity(facts(shipments), mugs)).toBe(sent);
      expect(isEverythingSent(facts(shipments))).toBe(sent === 3);
   });

   it('is everything once it is delivered by hand', () => {
      const order = { ...facts([]), fulfillment: { deliveredAt: DAY } };

      expect(sentQuantity(order, mugs)).toBe(3);
   });
});

it('knows whether something in a parcel came back', () => {
   const order = { positions: [{ id: 'mug', returnedQuantity: 1 }] };

   expect(hasReturnedItems(order, parcel('a', null))).toBe(true);
   expect(hasReturnedItems(order, parcel('a', null, { staff: 0 }))).toBe(false);
});

it.each([
   ['PENDING', 'SHIPPED', null],
   ['RECORDED', 'PARTIALLY_RETURNED', null],
   ['CANCELLED', 'CANCELLED', 'cancelled'],
   ['RECORDED', 'DELIVERED', 'DELIVERED'],
   ['RECORDED', 'RETURNED', 'RETURNED'],
] as const)('parcelProblem() of %s, %s: %s', (status, shipping, problem) => {
   const result = parcelProblem({ status, fulfillment: { status: shipping } });

   expect(result === null).toBe(problem === null);
   expect(result ?? '').toContain(problem ?? '');
});
