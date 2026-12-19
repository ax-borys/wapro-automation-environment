import currency from 'currency.js';
import type { OfferModel, ProductModel } from './offer.store';

export type OfferVat =
   | { type: 'single'; rate: ProductModel['tax'] }
   | { type: 'mixed'; rates: Array<ProductModel['tax']> }
   /** No linked products yet, so the rate is not known. */
   | { type: 'unknown' };

export function getOfferVat(offer: OfferModel): OfferVat {
   const items = Object.values(offer.items);

   if (!items.length) {
      return { type: 'unknown' };
   }

   const rates = [...new Set(items.map((item) => item.tax))];

   return rates.length === 1
      ? { type: 'single', rate: rates[0] }
      : { type: 'mixed', rates };
}

/**
 * Net value of a gross amount (in grosze) sold through `offer`, or null when
 * the offer is not linked. A mixed-VAT offer is split evenly across its
 * products, the same way receipts are generated for WAPRO.
 */
export function getOfferNet(
   offer: OfferModel,
   grossCents: number,
): currency | null {
   const items = Object.values(offer.items);

   if (!items.length) {
      return null;
   }

   const gross = currency(grossCents, { fromCents: true });

   return gross
      .distribute(items.length)
      .reduce(
         (net, share, i) => net.add(share.divide(1 + items[i].tax / 100)),
         currency(0),
      );
}
