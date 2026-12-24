import { useOrdersStore } from '@/entities/order/orders.store';
import { loadOrders } from '@/entities/order/load-orders';
import { fullOrder, item, product } from '@/entities/order/utils/fixtures';
import type { OfferModel } from './api';
import { fetchOffers } from './api';
import { linkOffer, loadOffers } from './load-offers';
import { useOffersStore } from './offer.store';

vi.mock('./api');

const linked = (id: string) => [{ ...product(id), quantity: 2 }];

const mugOffer = (items: OfferModel['items']): OfferModel => ({
   id: 'offer-mug',
   channelId: 'channel',
   externalId: 'mug',
   title: 'mug',
   imgSrc: null,
   approved: true,
   items,
});

const linksOfOrder = () =>
   useOrdersStore
      .getState()
      .orders.order.original.positions[0].offer?.items.map(
         ({ productId, quantity }) => ({ productId, quantity }),
      );

beforeEach(() => {
   useOffersStore.setState({ offers: null });
   useOrdersStore.setState({ orders: {} });
   useOrdersStore
      .getState()
      .saveOrders([fullOrder({ positions: [item('mug', {}, [])] })]);
});

describe('loadOffers()', () => {
   it('shows a colleague’s link in the orders that have the offer', async () => {
      vi.mocked(fetchOffers).mockResolvedValueOnce([mugOffer(linked('new'))]);
      await loadOffers();

      expect(useOffersStore.getState().offers).toMatchObject([
         { items: [{ id: 'new' }] },
      ]);
      expect(linksOfOrder()).toEqual([{ productId: 'new', quantity: 2 }]);
   });

   it.each(['offers', 'orders'] as const)(
      'gives way to orders asked for later, when the %s arrive first',
      async (first) => {
         const offers = Promise.withResolvers<Array<OfferModel>>();
         const answer = [
            fullOrder({ positions: [item('mug', {}, [product('newer')])] }),
         ];

         vi.mocked(fetchOffers).mockReturnValueOnce(offers.promise);

         const loadingOffers = loadOffers();
         const loadingOrders = loadOrders(async () => {
            if (first === 'offers') {
               await loadingOffers;
            }

            return answer;
         });

         if (first === 'orders') {
            await loadingOrders;
         }

         offers.resolve([mugOffer(linked('older'))]);
         await Promise.all([loadingOffers, loadingOrders]);

         expect(useOffersStore.getState().offers).toMatchObject([
            { items: [{ id: 'newer' }] },
         ]);
         expect(linksOfOrder()).toMatchObject([{ productId: 'newer' }]);
      },
   );

   it('doesn’t undo a link made while the answer was on its way', async () => {
      const answer = Promise.withResolvers<Array<OfferModel>>();

      vi.mocked(fetchOffers).mockReturnValueOnce(answer.promise);

      const loading = loadOffers();

      await linkOffer('offer-mug', linked('mine'));
      answer.resolve([mugOffer([])]);
      await loading;

      expect(useOffersStore.getState().offers).toMatchObject([
         { items: [{ id: 'mine' }] },
      ]);
      expect(linksOfOrder()).toEqual([{ productId: 'mine', quantity: 2 }]);
   });
});
