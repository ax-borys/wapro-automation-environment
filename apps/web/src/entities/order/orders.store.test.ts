import { useOrdersStore } from './orders.store';
import { delivery, fullOrder, item, product } from './utils/fixtures';

const store = () => useOrdersStore.getState();

beforeEach(() => useOrdersStore.setState({ orders: {} }));

describe('orders store', () => {
   it('keeps what staff typed when the order is loaded again', () => {
      store().saveOrders([fullOrder()]);
      store().setDraft('order', { fiscalNumber: 'W000001' });
      store().saveOrders([fullOrder({ total: 1 })]);

      expect(store().orders.order).toMatchObject({
         original: { total: 1 },
         draft: { fiscalNumber: 'W000001', invoiceNumber: null },
      });
   });

   it('shows new products only in the orders that have the offer', () => {
      const other = fullOrder({ id: 'other', positions: [item('cup')] });

      store().saveOrders([fullOrder(), other]);

      const before = store().orders.other;

      store().setOfferItems([
         { id: 'offer-mug', items: [{ ...product('new'), quantity: 3 }] },
      ]);

      expect(
         store().orders.order.original.positions[0].offer?.items,
      ).toMatchObject([{ productId: 'new', quantity: 3 }]);
      expect(store().orders.other).toBe(before);
   });

   it('shows a delivery method’s product', () => {
      store().saveOrders([fullOrder({ positions: [delivery(1000, null)] })]);
      store().setDeliveryProducts([
         { id: 'courier', product: product('parcel') },
      ]);

      expect(
         store().orders.order.original.positions[0].deliveryMethod,
      ).toMatchObject({ productId: 'parcel', product: { id: 'parcel' } });
   });
});
