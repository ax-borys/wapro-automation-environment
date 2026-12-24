import type { FullOrder } from '@wae/contract';
import { uniqueBy } from '@wae/lib';
import { latestDeliveryProducts } from '@/entities/channel/delivery-methods';
import { latestOfferItems, useOffersStore } from '@/entities/offer/offer.store';
import { nextMoment } from '@/lib/latest';
import { latestOrders, useOrdersStore } from './orders.store';
import { useWorkListStore } from './work-list.store';

/**
 * Saves orders the API sent. Their offers' and deliveries' products go to every
 * other order that has them too, unless newer ones are known.
 */
function saveAnswer(orders: Array<FullOrder>, askedAt: number) {
   const { saveOrders, setOfferItems, setDeliveryProducts } =
      useOrdersStore.getState();
   const positions = orders.flatMap((order) => order.positions);
   const offers = uniqueBy(
      positions.flatMap(({ offer }) => offer ?? []),
      ({ id }) => id,
   ).map((offer) => ({
      ...offer,
      items: latestOfferItems.load(
         offer.id,
         offer.items.map(({ product, quantity }) => ({ ...product, quantity })),
         askedAt,
      ),
   }));
   const methods = uniqueBy(
      positions.flatMap(({ deliveryMethod }) => deliveryMethod ?? []),
      ({ id }) => id,
   ).map(({ id, product }) => ({
      id,
      product: latestDeliveryProducts.load(id, product, askedAt),
   }));

   saveOrders(orders);
   setOfferItems(offers);
   setDeliveryProducts(methods);
   useOffersStore.getState().addOffers(offers);
}

/**
 * Saves loaded orders. The ones with newer data keep it: they were changed here
 * while the answer was on its way, or another load was asked for later.
 */
export const saveLoaded = (orders: Array<FullOrder>, askedAt: number): void =>
   saveAnswer(
      orders.filter(
         (order) => latestOrders.load(order.id, order, askedAt) === order,
      ),
      askedAt,
   );

/** Loads orders into the store, for every page, and gives their ids. */
export async function loadOrders(
   load: () => Promise<Array<FullOrder>>,
): Promise<Array<string>> {
   const askedAt = nextMoment();
   const orders = await load();

   saveLoaded(orders, askedAt);

   return orders.map(({ id }) => id);
}

/** Changes orders and shows them so, also on the lists they now belong to. */
export async function changeOrders(
   change: () => Promise<Array<FullOrder>>,
): Promise<void> {
   const askedAt = nextMoment();
   const orders = await change();

   orders.forEach((order) => latestOrders.change(order.id, order));
   saveAnswer(orders, askedAt);
   useWorkListStore.getState().addChanged(orders.map(({ id }) => id));
}
