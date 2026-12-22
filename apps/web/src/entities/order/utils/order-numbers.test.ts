import { delivery, fullOrder, item, orderModel, product, shipping } from './fixtures';
import {
   fiscalNumberDigits,
   followingFiscalNumbers,
   formatFiscalNumber,
} from './fiscal-numbers';
import { getOrderTotals } from './get-order-totals';

const orderWith = (
   id: string,
   overrides: Parameters<typeof fullOrder>[0] = {},
) => orderModel(fullOrder({ id, ...overrides }));

describe('fiscal numbers', () => {
   it('are shown as digits and saved as printed', () => {
      expect(formatFiscalNumber(48_213)).toBe('W048213');
      expect(fiscalNumberDigits('W048213')).toBe('48213');
      expect(fiscalNumberDigits(null)).toBe('');
   });

   it('count up, skipping orders that get no receipt now', () => {
      const orders = [
         orderWith('before'),
         orderWith('typed'),
         orderWith('invoice', { requiredDocumentType: 'INVOICE' }),
         orderWith('cancelled', { status: 'CANCELLED' }),
         orderWith('on hold', { fulfillment: shipping('SUSPENDED') }),
         orderWith('next'),
         { ...orderWith('recording'), isRecording: true },
         orderWith('last'),
      ];

      expect(followingFiscalNumbers(orders, 'typed', 7)).toEqual([
         { id: 'next', fiscalNumber: 'W000008' },
         { id: 'last', fiscalNumber: 'W000009' },
      ]);
   });
});

describe('getOrderTotals()', () => {
   it('splits the gross into net and VAT', () => {
      expect(getOrderTotals(fullOrder())).toEqual({
         gross: 5000,
         net: 3252 + 813,
         vat: 5000 - 3252 - 813,
      });
   });

   it('uses each product’s rate', () => {
      const positions = [item('set', {}, [product('a', 23), product('b', 8)])];
      // 40.00 → 20.00 at 23% and 20.00 at 8%.
      const net = 1626 + 1852;

      expect(getOrderTotals(fullOrder({ total: 4000, positions }))).toEqual({
         gross: 4000,
         net,
         vat: 4000 - net,
      });
   });

   it('leaves out removed items and a free delivery', () => {
      const positions = [item('mug', { removedQuantity: 1 }), delivery(0, null)];

      expect(getOrderTotals(fullOrder({ total: 2000, positions })).net).toBe(
         1626,
      );
   });

   it('doesn’t know the tax while something isn’t linked', () => {
      const positions = [item('mug', {}, [])];

      expect(getOrderTotals(fullOrder({ total: 4000, positions }))).toEqual({
         gross: 4000,
         net: null,
         vat: null,
      });
   });

   it('stays the same after a refund removed items', () => {
      const refund = {
         id: 'refund',
         orderId: 'order',
         positionId: 'mug',
         amount: 2000,
         createdAt: new Date(),
         updatedAt: new Date(),
      };
      const refunded = (removedQuantity: number) =>
         fullOrder({
            status: 'PARTIALLY_REFUNDED',
            positions: [item('mug', { removedQuantity }), delivery(1000)],
            refunds: [refund],
         });

      expect(getOrderTotals(refunded(1))).toEqual(getOrderTotals(fullOrder()));
      // One mug was already gone before recording: which one was charged?
      expect(getOrderTotals({ ...refunded(2), total: 3000 }).net).toBeNull();
   });
});
