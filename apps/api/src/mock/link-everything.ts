import { getDeliveryMethods, mapDeliveryMethod } from '@wae/channel';
import type { Tx } from '@wae/db';
import {
   getAllOffersWithItems,
   getAllProducts,
   updateAndUnlinkItems,
} from '@wae/offer';

/** The mock WAPRO's delivery product. */
const DELIVERY_PRODUCT = 'Dostawa';

/**
 * Links every unlinked offer and delivery method to some product, so that
 * mock orders can be recorded without linking each by hand.
 */
export async function linkEverything(tx: Tx): Promise<{ linked: number }> {
   const all = await getAllProducts(tx);
   const delivery = all.find((product) => product.name === DELIVERY_PRODUCT);
   const products = all.filter((product) => product !== delivery);
   const offers = (await getAllOffersWithItems(tx)).filter(
      (offer) => !offer.items.length,
   );
   const methods = (await getDeliveryMethods(tx)).filter(
      (method) => method.productId === null,
   );

   if (!delivery || !products.length) {
      return { linked: 0 };
   }

   for (const [i, offer] of offers.entries()) {
      await updateAndUnlinkItems(tx, {
         offerId: offer.id,
         items: [{ productId: products[i % products.length].id, quantity: 1 }],
      });
   }

   for (const { id } of methods) {
      await mapDeliveryMethod(tx, {
         deliveryMethodId: id,
         productId: delivery.id,
      });
   }

   return { linked: offers.length + methods.length };
}
