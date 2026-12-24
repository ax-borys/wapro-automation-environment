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

const cupOffer = { ...mugOffer([]), id: 'offer-cup', title: 'cup' };
const offerIds = () =>
   useOffersStore.getState().offers?.map(({ id }) => id);

/** Two loads: the later one also has a new offer. */
function loadTwice() {
   const [older, newer] = [
      Promise.withResolvers<Array<OfferModel>>(),
      Promise.withResolvers<Array<OfferModel>>(),
   ];

   vi.mocked(fetchOffers)
      .mockReturnValueOnce(older.promise)
      .mockReturnValueOnce(newer.promise);

   return { older, newer, loading: [loadOffers(), loadOffers()] };
}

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

   it('keeps a new offer when an older answer arrives last', async () => {
      const { older, newer, loading } = loadTwice();

      newer.resolve([mugOffer([]), cupOffer]);
      await loading[1];
      older.resolve([mugOffer([])]);
      await loading[0];

      expect(offerIds()).toEqual(['offer-mug', 'offer-cup']);
   });

   it('shows an older answer when the later load failed', async () => {
      const { older, newer, loading } = loadTwice();

      newer.reject(new Error('No.'));
      await expect(loading[1]).rejects.toThrow('No.');
      older.resolve([mugOffer([])]);
      await loading[0];

      expect(offerIds()).toEqual(['offer-mug']);
   });

   it.each([
      ['the first', null],
      ['a later', [mugOffer([])]],
   ])(
      'keeps an unknown offer of orders that arrived during %s load',
      async (_, before) => {
         const answer = Promise.withResolvers<Array<OfferModel>>();

         useOffersStore.setState({ offers: before });
         vi.mocked(fetchOffers).mockReturnValueOnce(answer.promise);

         const loading = loadOffers();

         await loadOrders(() =>
            Promise.resolve([
               fullOrder({ id: 'other', positions: [item('cup', {}, [])] }),
            ]),
         );
         await linkOffer('offer-cup', linked('mine'));
         answer.resolve([mugOffer([])]);
         await loading;

         expect(useOffersStore.getState().offers).toMatchObject([
            { id: 'offer-mug', items: [] },
            { id: 'offer-cup', items: [{ id: 'mine' }] },
         ]);

         // The next answer is newer than those orders.
         vi.mocked(fetchOffers).mockResolvedValueOnce([mugOffer([])]);
         await loadOffers();
         expect(offerIds()).toEqual(['offer-mug']);
      },
   );
});
