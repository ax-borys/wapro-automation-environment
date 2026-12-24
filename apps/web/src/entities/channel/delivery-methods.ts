import type { Product } from '@wae/contract';
import { useOrdersStore } from '@/entities/order/orders.store';
import { createLatest, nextMoment } from '@/lib/latest';
import type { DeliveryMethodModel } from './api';
import { fetchDeliveryMethods, mapDeliveryMethod } from './api';

/** Which product of a delivery method is the latest: loaded, or linked here. */
export const latestDeliveryProducts = createLatest<Product | null>();

/** Loads all methods, their products also into every order that uses them. */
export async function loadDeliveryMethods(): Promise<
   Array<DeliveryMethodModel>
> {
   const askedAt = nextMoment();
   const loaded = await fetchDeliveryMethods();
   const methods = loaded.map((method) => {
      const product = latestDeliveryProducts.load(
         method.id,
         method.product,
         askedAt,
      );

      return { ...method, productId: product?.id ?? null, product };
   });

   useOrdersStore.getState().setDeliveryProducts(methods);

   return methods;
}

/** Saves a method's product, and shows it in every order that uses it. */
export async function linkDeliveryMethod(
   input: Parameters<typeof mapDeliveryMethod>[0],
): Promise<DeliveryMethodModel> {
   const method = await mapDeliveryMethod(input);

   latestDeliveryProducts.change(method.id, method.product);
   useOrdersStore.getState().setDeliveryProducts([method]);

   return method;
}
