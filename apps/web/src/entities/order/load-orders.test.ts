import type { FullOrder, Product } from '@wae/contract';
import { linkDeliveryMethod } from '@/entities/channel/delivery-methods';
import { mapDeliveryMethod } from '@/entities/channel/api';
import { linkOffer } from '@/entities/offer/load-offers';
import { useOffersStore } from '@/entities/offer/offer.store';
import { changeOrders, loadOrders } from './load-orders';
import { useOrdersStore } from './orders.store';
import { delivery, fullOrder, item, product } from './utils/fixtures';

vi.mock('@/entities/channel/api');
vi.mock('@/entities/offer/api');

/** An order of a mug, linked to the product. */
const orderOf = (id: string, linked: Array<Product>) =>
   fullOrder({ id, positions: [item('mug', {}, linked)] });

const mugOffer = (linked: Array<Product>) => {
   const { offer } = item('mug', {}, linked);

   if (!offer) {
      throw new Error('The fixture has no offer.');
   }

   return {
      ...offer,
      title: 'Old title',
      items: linked.map((p) => ({ ...p, quantity: 1 })),
   };
};

const positionOf = (id: string) =>
   useOrdersStore.getState().orders[id].original.positions[0];
const linksOf = (id: string) =>
   positionOf(id).offer?.items.map(({ productId }) => productId);
const offers = () => useOffersStore.getState().offers;

beforeEach(() => {
   useOrdersStore.setState({ orders: {} });
   useOffersStore.setState({ offers: null });
});

describe('loaded orders', () => {
   it('keep what changed while the answer was on its way', async () => {
      const answer = Promise.withResolvers<Array<FullOrder>>();
      const loading = loadOrders(() => answer.promise);

      await changeOrders(() => Promise.resolve([fullOrder({ total: 2 })]));
      answer.resolve([fullOrder({ total: 1 }), fullOrder({ id: 'other' })]);

      expect(await loading).toEqual(['order', 'other']);
      expect(useOrdersStore.getState().orders).toMatchObject({
         order: { original: { total: 2 } },
         other: { original: { total: 5000 } },
      });
   });

   it('update the offers they have, and add unknown ones', async () => {
      const untouched = { ...mugOffer([]), id: 'untouched' };

      useOffersStore.setState({ offers: [mugOffer([]), untouched] });
      await loadOrders(() =>
         Promise.resolve([
            orderOf('a', [product('mug')]),
            fullOrder({ id: 'b', positions: [item('cup')] }),
         ]),
      );

      expect(offers()).toMatchObject([
         {
            id: 'offer-mug',
            title: 'mug',
            items: [{ id: 'mug', quantity: 1 }],
         },
         untouched,
         { id: 'offer-cup' },
      ]);
   });

   it('leave the offers alone while nobody has loaded them', async () => {
      await loadOrders(() => Promise.resolve([fullOrder()]));

      expect(offers()).toBeNull();
   });

   it('bring newer products to the other orders', async () => {
      await loadOrders(() =>
         Promise.resolve([
            orderOf('a', []),
            fullOrder({ id: 'b', positions: [delivery(1000, null)] }),
         ]),
      );
      await loadOrders(() =>
         Promise.resolve([
            orderOf('c', [product('mug')]),
            fullOrder({ id: 'd', positions: [delivery(1000)] }),
         ]),
      );

      expect(linksOf('a')).toEqual(['mug']);
      expect(positionOf('b').deliveryMethod?.productId).toBe('delivery');
   });

   it('don’t undo a link made while the answer was on its way', async () => {
      const [, courier] = fullOrder().positions;

      if (!courier.deliveryMethod) {
         throw new Error('The fixture has no delivery method.');
      }

      vi.mocked(mapDeliveryMethod).mockResolvedValueOnce({
         ...courier.deliveryMethod,
         channel: { name: 'main' },
      });
      useOffersStore.setState({ offers: [mugOffer([])] });

      const answer = Promise.withResolvers<Array<FullOrder>>();
      const loading = loadOrders(() => answer.promise);

      await linkOffer('offer-mug', [{ ...product('mug'), quantity: 1 }]);
      await linkDeliveryMethod({
         deliveryMethodId: 'courier',
         productId: 'delivery',
      });
      answer.resolve([
         orderOf('a', []),
         fullOrder({ id: 'b', positions: [delivery(1000, null)] }),
      ]);
      await loading;

      expect(linksOf('a')).toEqual(['mug']);
      expect(offers()).toMatchObject([{ items: [{ id: 'mug' }] }]);
      expect(positionOf('b').deliveryMethod?.productId).toBe('delivery');
   });
});
