import type { FullOrder } from '@wae/contract';
import { delivery, fullOrder, item, shipment } from './fixtures';
import type { RefundLine } from './refund-draft';
import { refundLinesOf, refundsOf, withQuantity } from './refund-draft';

const recorded = (overrides: Partial<FullOrder> = {}) => {
   const order = fullOrder({
      status: 'RECORDED',
      shipments: [shipment()],
      ...overrides,
   });

   return {
      ...order,
      positions: order.positions.map((position) => ({
         ...position,
         chargedQuantity:
            position.chargedQuantity ??
            position.quantity - position.removedQuantity,
      })),
   };
};

const chosen = (lines: Array<RefundLine>) =>
   lines.flatMap(({ title, quantity, amount }) =>
      quantity > 0 ? [[title, quantity, amount]] : [],
   );

/** Chooses one line, with an amount typed over the suggested one. */
const choose = (order: FullOrder, title: string, amount?: string) =>
   refundLinesOf(order).map((line) => {
      if (line.title !== title) {
         return line;
      }

      const one = withQuantity(line, 1);

      return amount === undefined ? one : { ...one, amount };
   });

describe('refundLinesOf()', () => {
   it('chooses nothing when the channel removed nothing', () => {
      expect(chosen(refundLinesOf(recorded()))).toEqual([]);
   });

   it('chooses what the channel removed', () => {
      const order = recorded({
         positions: [item('mug', { sourceQuantity: 1 }), delivery(1000)],
      });

      expect(chosen(refundLinesOf(order))).toEqual([['mug', 1, '20,00']]);
   });

   it('also chooses the delivery when every item was removed', () => {
      const order = recorded({
         positions: [item('mug', { sourceQuantity: 0 }), delivery(1000)],
      });

      expect(chosen(refundLinesOf(order))).toEqual([
         ['mug', 2, '40,00'],
         ['delivery', 1, '10,00'],
      ]);
   });

   it('leaves out what was refunded already', () => {
      const order = recorded({
         refunds: [
            {
               id: 'refund',
               orderId: 'order',
               positionId: 'delivery',
               quantity: 1,
               amount: 1000,
               createdAt: new Date(),
               updatedAt: new Date(),
            },
         ],
      });

      expect(refundLinesOf(order).map((line) => line.title)).toEqual([
         'mug',
         'Compensation',
      ]);
   });

   it('leaves out an item whose only charged piece was refunded', () => {
      // Two ordered, one removed before recording: 20.00 + delivery 10.00.
      const order = recorded({
         total: 3000,
         positions: [
            item('mug', {
               sourceQuantity: 1,
               removedQuantity: 1,
               chargedQuantity: 1,
            }),
            delivery(1000),
         ],
         refunds: [
            {
               id: 'refund',
               orderId: 'order',
               positionId: 'mug',
               quantity: 1,
               amount: 2000,
               createdAt: new Date(),
               updatedAt: new Date(),
            },
         ],
      });

      expect(refundLinesOf(order).map((line) => line.title)).toEqual([
         'delivery',
         'Compensation',
      ]);
   });

   it('offers no compensation before the buyer paid', () => {
      const lines = refundLinesOf(recorded({ payments: [] }));

      expect(lines.map((line) => line.kind)).toEqual(['PRODUCT', 'DELIVERY']);
   });
});

describe('refundsOf()', () => {
   it('gives the refunds to send', () => {
      const order = recorded();
      const result = refundsOf(order, choose(order, 'mug', '12,50'));

      expect(result).toMatchObject({
         refunds: [{ positionId: 'mug', amount: 1250, quantity: 1 }],
         total: 1250,
      });
   });

   it.each([
      ['mug', '20,01', 'higher than the price'],
      ['mug', 'abc', 'Enter an amount'],
      ['mug', '0', 'Enter an amount'],
      ['delivery', '10,01', 'at most 10,00 zł'],
      ['Compensation', '50,01', 'at most 50,00 zł'],
   ])('refuses %s for %s', (title, amount, problem) => {
      const order = recorded();
      const result = refundsOf(order, choose(order, title, amount));

      expect(result.problem).toContain(problem);
   });

   it('refuses an empty form', () => {
      const order = recorded();

      expect(refundsOf(order, refundLinesOf(order)).problem).toContain(
         'Choose',
      );
   });

   it('counts the refunds of the form together', () => {
      const order = recorded();
      // 50.00 paid: everything, and then compensation on top.
      const lines = refundLinesOf(order).map((line) => {
         const all = withQuantity(line, line.maxQuantity);

         return line.kind === 'COMPENSATION' ? { ...all, amount: '1' } : all;
      });

      expect(refundsOf(order, lines).problem).toContain('at most 0,00 zł');
   });
});

describe('an item refunded in parts', () => {
   const half = recorded({
      positions: [item('mug', { removedQuantity: 1 }), delivery(1000)],
      status: 'PARTIALLY_REFUNDED',
      total: 5000,
      refunds: [
         {
            id: 'refund',
            orderId: 'order',
            positionId: 'mug',
            quantity: 1,
            amount: 1500,
            createdAt: new Date(),
            updatedAt: new Date(),
         },
      ],
   });
   const order = {
      ...half,
      positions: half.positions.map((p) =>
         p.id === 'mug' ? { ...p, chargedQuantity: 2 } : p,
      ),
   };
   const typed = (amount: string) =>
      refundLinesOf(order).map((line) =>
         line.title === 'mug' ? { ...line, amount } : line,
      );

   it('takes an amount without another item', () => {
      expect(refundsOf(order, typed('5'))).toMatchObject({
         refunds: [{ positionId: 'mug', amount: 500, quantity: 0 }],
      });
   });

   it('is at most what was left of its price', () => {
      expect(refundsOf(order, typed('5,01')).problem).toContain(
         'higher than the price',
      );
   });
});
