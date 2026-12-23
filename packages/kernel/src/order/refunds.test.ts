import type { NewRefund, RefundFacts } from './refunds';
import {
   isRefundNeeded,
   refundNeededQuantity,
   refundProblem,
   refundableQuantity,
   refundStatusOf,
   refundedItemsLeft,
   refundedQuantity,
} from './refunds';

const mug = (amount: number) => ({
   positionId: 'mug',
   quantity: null,
   amount,
});
const compensation = (amount: number) => ({
   positionId: null,
   quantity: null,
   amount,
});

// Two mugs at 20.00 and a delivery of 10.00: 50.00, all paid.
const facts = (overrides: Partial<RefundFacts> = {}): RefundFacts => ({
   status: 'RECORDED',
   total: 5000,
   positions: [
      { id: 'mug', chargedQuantity: 2, unitPrice: 2000 },
      { id: 'delivery', chargedQuantity: 1, unitPrice: 1000 },
   ],
   payments: [{ status: 'PAID', amount: 5000 }],
   refunds: [],
   ...overrides,
});

describe('refundProblem()', () => {
   it.each<[string, Partial<RefundFacts>, NewRefund, string | null]>([
      ['a whole position', {}, mug(4000), null],
      ['more than the position', {}, mug(4001), 'at most 40,00 zł more'],
      [
         'the rest of a position',
         { refunds: [mug(1500)] },
         mug(2501),
         'at most 25,00 zł more',
      ],
      ['the delivery', {}, { positionId: 'delivery', quantity: null, amount: 1000 }, null],
      [
         'a position of another order',
         {},
         { positionId: 'other', amount: 1 },
         'another order',
      ],
      ['compensation up to what was paid', {}, compensation(5000), null],
      [
         'compensation over what is left of the payment',
         { refunds: [mug(4000)] },
         compensation(1001),
         'at most 10,00 zł',
      ],
      [
         'compensation counts earlier compensation',
         { refunds: [compensation(4500)] },
         compensation(501),
         'at most 5,00 zł',
      ],
      [
         'compensation when nothing is paid yet',
         { payments: [{ status: 'PENDING', amount: 5000 }] },
         compensation(1),
         'at most 0,00 zł',
      ],
      ['a pending order', { status: 'PENDING' }, mug(1), "can't be refunded"],
      ['a refunded order', { status: 'REFUNDED' }, mug(1), "can't be refunded"],
      [
         'a partly refunded order',
         { status: 'PARTIALLY_REFUNDED', refunds: [mug(2000)] },
         mug(2000),
         null,
      ],
   ])('%s', (_, overrides, refund, problem) => {
      const result = refundProblem(facts(overrides), refund);

      if (problem === null) {
         expect(result).toBeNull();
      } else {
         expect(result).toContain(problem);
      }
   });
});

describe('refundStatusOf()', () => {
   it.each<[string, RefundFacts['refunds'], string]>([
      ['no refunds', [], 'RECORDED'],
      ['only compensation', [compensation(5000)], 'RECORDED'],
      ['one item', [mug(2000)], 'PARTIALLY_REFUNDED'],
      [
         'only delivery',
         [{ positionId: 'delivery', quantity: null, amount: 1000 }],
         'PARTIALLY_REFUNDED',
      ],
      ['every item, delivery not', [mug(4000)], 'PARTIALLY_REFUNDED'],
      [
         'every position',
         [mug(4000), { positionId: 'delivery', quantity: null, amount: 1000 }],
         'REFUNDED',
      ],
   ])('%s → %s', (_, refunds, expected) => {
      expect(refundStatusOf(facts({ refunds }))).toBe(expected);
   });

   it('needs a refund before the order is fully refunded', () => {
      const free = facts({
         total: 0,
         positions: [{ id: 'delivery', chargedQuantity: 1, unitPrice: 0 }],
      });

      expect(refundStatusOf(free)).toBe('RECORDED');
   });

   it('counts a free delivery as refunded once the items are', () => {
      const freeDelivery = facts({
         total: 4000,
         positions: [
            { id: 'mug', chargedQuantity: 2, unitPrice: 2000 },
            { id: 'delivery', chargedQuantity: 1, unitPrice: 0 },
         ],
         refunds: [mug(4000)],
      });

      expect(refundStatusOf(freeDelivery)).toBe('REFUNDED');
   });

   it('leaves out items removed before recording', () => {
      // One of the two mugs was never charged.
      const oneMug = facts({
         total: 3000,
         positions: [
            { id: 'mug', chargedQuantity: 1, unitPrice: 2000 },
            { id: 'delivery', chargedQuantity: 1, unitPrice: 1000 },
         ],
         refunds: [mug(2000)],
      });
      const delivery = { positionId: 'delivery', quantity: null, amount: 1000 };

      expect(refundStatusOf(oneMug)).toBe('PARTIALLY_REFUNDED');
      expect(refundProblem(oneMug, mug(1))).toContain('at most 0,00 zł more');
      expect(refundProblem(oneMug, delivery)).toBeNull();
      expect(
         refundStatusOf({ ...oneMug, refunds: [mug(2000), delivery] }),
      ).toBe('REFUNDED');
   });

   it.each(['PENDING', 'CANCELLED'] as const)(
      'leaves a %s order alone',
      (status) => {
         expect(refundStatusOf(facts({ status }))).toBe(status);
      },
   );
});

const part = (quantity: number, amount: number) => ({
   positionId: 'mug',
   quantity,
   amount,
});

const removedTwo = {
   id: 'mug',
   kind: 'PRODUCT' as const,
   chargedQuantity: 3,
   quantity: 3,
   sourceQuantity: 1,
   removedQuantity: 0,
   restoredQuantity: 0,
};

const needed = (
   status: 'PENDING' | 'RECORDED' | 'REFUNDED',
   unitPrice = 1800,
) => isRefundNeeded({ status, refunds: [], positions: [{ ...removedTwo, unitPrice }] });

describe('refundNeededQuantity()', () => {
   it.each([
      ['what the channel removed', {}, 0, 2],
      ['not what was removed before recording', { chargedQuantity: 2 }, 0, 1],
      ['not what staff keep', { restoredQuantity: 1 }, 0, 1],
      ['not what was refunded', {}, 1, 1],
      ['a refunded item once', { removedQuantity: 1 }, 1, 1],
      ['nothing when more was refunded', {}, 3, 0],
      ['nothing for a delivery', { sourceQuantity: null }, 0, 0],
      [
         'before recording what a parcel holds',
         { chargedQuantity: null, removedQuantity: 1 },
         0,
         1,
      ],
   ])('counts %s', (_, overrides, refunded, expected) => {
      expect(
         refundNeededQuantity(
            { status: 'RECORDED', refunds: [part(refunded, 100)] },
            { ...removedTwo, ...overrides },
         ),
      ).toBe(expected);
   });

   it('matters only while the order can be refunded', () => {
      expect(needed('RECORDED')).toBe(true);
      expect(needed('PENDING')).toBe(false);
      expect(needed('REFUNDED')).toBe(false);
   });

   it('never matters for free items', () => {
      expect(needed('RECORDED', 0)).toBe(false);
   });
});

describe('refundedItemsLeft()', () => {
   const position = { id: 'mug', unitPrice: 2000 };

   it.each([
      ['nothing was refunded', [], 0],
      ['an item was refunded whole', [part(1, 2000)], 0],
      ['half of one was', [part(1, 1000)], 1000],
      ['both halves were', [part(1, 1000), part(0, 1000)], 0],
      ['the refund was another position\'s', [compensation(500)], 0],
   ])('is what is left of the refunded items when %s', (_, refunds, left) => {
      expect(refundedItemsLeft({ refunds }, position)).toBe(left);
   });
});

it('counts refunded items, all of them once the order is REFUNDED', () => {
   const position = { id: 'mug', kind: 'PRODUCT' as const, chargedQuantity: 3 };
   const order = { status: 'PARTIALLY_REFUNDED' as const, refunds: [part(1, 100), part(0, 100)] };

   expect(refundedQuantity(order, position)).toBe(1);
   expect(refundableQuantity(order, position)).toBe(2);
   expect(refundedQuantity({ ...order, status: 'REFUNDED' }, position)).toBe(3);
   expect(refundedQuantity(order, { ...position, kind: 'DELIVERY' })).toBe(0);
});
