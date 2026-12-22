import { describe, expect, it } from 'vitest';
import type { ReceiptOrder } from './receipt-positions';
import { receiptPositions } from './receipt-positions';

type OrderPosition = ReceiptOrder['positions'][number];

const product = (externalId: string, tax: 0 | 8 | 23 = 23) => ({
   externalId,
   tax,
   name: `Product ${externalId}`,
});

const item = (overrides: Partial<OrderPosition> = {}): OrderPosition => ({
   kind: 'PRODUCT',
   title: 'Mug',
   quantity: 1,
   removedQuantity: 0,
   unitPrice: 1230,
   offer: { items: [{ product: product('1'), quantity: 1 }] },
   deliveryMethod: null,
   ...overrides,
});

const delivery = (overrides: Partial<OrderPosition> = {}) =>
   item({
      kind: 'DELIVERY',
      title: 'Courier',
      unitPrice: 999,
      offer: null,
      deliveryMethod: { name: 'Courier', product: product('9') },
      ...overrides,
   });

const receipt = (total: number, ...positions: Array<OrderPosition>) =>
   receiptPositions({ externalId: 'order-1', total, positions });

/** Product, pieces and price of each line. */
const lines = (...args: Parameters<typeof receipt>) =>
   receipt(...args).map((p) => [p.productId, p.quantity, p.priceBrutto]);

describe('receiptPositions()', () => {
   it('puts items and the delivery on the receipt', () => {
      expect(receipt(3459, item({ quantity: 2 }), delivery())).toEqual([
         {
            productId: 1,
            quantity: 2,
            priceBrutto: 12.3,
            priceNetto: 10,
            vatCode: '23',
            discount: 0,
         },
         {
            productId: 9,
            quantity: 1,
            priceBrutto: 9.99,
            priceNetto: 8.12,
            vatCode: '23',
            discount: 0,
         },
      ]);
   });

   it('leaves out removed items and a free delivery', () => {
      expect(
         lines(
            1230,
            item({ quantity: 3, removedQuantity: 2 }),
            item({ title: 'Gone', removedQuantity: 1 }),
            delivery({ unitPrice: 0, deliveryMethod: null }),
         ),
      ).toEqual([[1, 1, 12.3]]);
   });

   it('splits the price between the products and their pieces', () => {
      const offer = {
         items: [
            { product: product('1'), quantity: 2 },
            { product: product('2', 8), quantity: 1 },
         ],
      };

      // 10.01 = 5.01 for two pieces, and 5.00 for one.
      expect(
         lines(2002, item({ quantity: 2, unitPrice: 1001, offer })),
      ).toEqual([
         [1, 2, 2.51],
         [1, 2, 2.5],
         [2, 2, 5],
      ]);
   });

   it.each([
      ['an item', item({ offer: { items: [] } })],
      [
         'a paid delivery',
         delivery({ deliveryMethod: { name: 'Courier', product: null } }),
      ],
   ])('refuses %s without a product', (_, position) => {
      expect(() => receipt(position.unitPrice, position)).toThrow(
         `"${position.title}" isn't linked to a WAPRO product`,
      );
   });

   it('refuses a receipt for another amount than the order', () => {
      expect(() => receipt(1300, item())).toThrow(
         'Order order-1 costs 13,00 zł, but its receipt would be for 12,30 zł.',
      );
   });

   it('refuses an order with nothing left', () => {
      expect(() => receipt(0, item({ removedQuantity: 1 }))).toThrow(
         'nothing left',
      );
   });
});
