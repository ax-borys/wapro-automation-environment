import type { RefundFacts } from './refunds';
import type { NewRefund } from './refunds';
import {
   isRefundNeeded,
   refundNeededQuantity,
   refundProblem,
   refundStatusOf,
} from './refunds';

const mug = (amount: number) => ({ positionId: 'mug', amount });
const compensation = (amount: number) => ({ positionId: null, amount });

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
      ['the delivery', {}, { positionId: 'delivery', amount: 1000 }, null],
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
         [{ positionId: 'delivery', amount: 1000 }],
         'PARTIALLY_REFUNDED',
      ],
      ['every item, delivery not', [mug(4000)], 'PARTIALLY_REFUNDED'],
      [
         'every position',
         [mug(4000), { positionId: 'delivery', amount: 1000 }],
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
      const delivery = { positionId: 'delivery', amount: 1000 };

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

const removedTwo = {
   quantity: 3,
   sourceQuantity: 1,
   removedQuantity: 0,
   restoredQuantity: 0,
   refundedQuantity: 0,
};

const needed = (
   status: 'PENDING' | 'RECORDED' | 'REFUNDED',
   shipments = ['parcel'],
   deliveredAt: Date | null = null,
   unitPrice = 1800,
) =>
   isRefundNeeded({
      status,
      shipments,
      fulfillment: { deliveredAt },
      positions: [{ ...removedTwo, unitPrice }],
   });

describe('refundNeededQuantity()', () => {
   it.each([
      ['what the channel removed', {}, 2],
      ['not what WAE removed', { removedQuantity: 1 }, 1],
      ['not what staff restored', { restoredQuantity: 1 }, 1],
      ['not what was refunded', { refundedQuantity: 2 }, 0],
      ['nothing when more was refunded', { refundedQuantity: 3 }, 0],
      ['nothing for a delivery', { sourceQuantity: null }, 0],
   ])('counts %s', (_, overrides, expected) => {
      expect(refundNeededQuantity({ ...removedTwo, ...overrides })).toBe(
         expected,
      );
   });

   it('matters only while the order can be refunded', () => {
      expect(needed('RECORDED')).toBe(true);
      expect(needed('PENDING')).toBe(false);
      expect(needed('REFUNDED')).toBe(false);
   });

   it('matters only for an order with a shipment, or delivered', () => {
      expect(needed('RECORDED', [])).toBe(false);
      expect(needed('RECORDED', [], new Date())).toBe(true);
   });

   it('never matters for free items', () => {
      expect(needed('RECORDED', ['parcel'], null, 0)).toBe(false);
   });
});
