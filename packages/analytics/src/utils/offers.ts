import type { OfferSales, OfferStock } from '@wae/contract';
import type { Range } from '@wae/kernel';
import { availableStock, daysOfStock, isLowStock } from '@wae/kernel';
import type { SoldItem } from '../queries/orders';
import type { StockedOffer } from '../queries/stock';
import { isWithin } from './sales';

/** The days that say how fast an offer sells, today included. */
export const PACE_DAYS = 30;

export type SoldOffer = Pick<OfferSales, 'id' | 'units' | 'revenue'>;

/** What was sold in the range, by offer: the best sellers first. */
export function soldOffers(
   items: Array<SoldItem>,
   range: Range,
): Array<SoldOffer> {
   const offers = new Map<string, SoldOffer>();

   for (const { offerId: id, placedAt, units, unitPrice } of items) {
      if (!isWithin(placedAt, range)) {
         continue;
      }

      const sold = offers.get(id) ?? { id, units: 0, revenue: 0 };

      offers.set(id, {
         id,
         units: sold.units + units,
         revenue: sold.revenue + units * unitPrice,
      });
   }

   return [...offers.values()]
      .filter(({ units }) => units > 0)
      .sort(
         (a, b) =>
            b.units - a.units ||
            b.revenue - a.revenue ||
            (a.id < b.id ? -1 : 1),
      );
}

/** An offer's stock, and how long it lasts at the pace of PACE_DAYS. */
export function stockOf(
   { id, title, imgSrc, items }: StockedOffer,
   reserved: Map<string, number>,
   unitsSold: number,
): OfferStock {
   const stock = availableStock(
      items.map(({ quantity, product }) => ({
         stock: product.stock,
         reserved: reserved.get(product.id) ?? 0,
         quantity,
      })),
   );

   return {
      id,
      title,
      imgSrc,
      stock,
      daysLeft: daysOfStock(stock, unitsSold, PACE_DAYS),
   };
}

/** Out of stock first, then the ones that run out first. */
export const lowStockOf = (offers: Array<OfferStock>): Array<OfferStock> =>
   offers
      .filter((offer) => isLowStock(offer))
      .sort(
         (a, b) =>
            Number(b.stock === 0) - Number(a.stock === 0) ||
            (a.daysLeft ?? 0) - (b.daysLeft ?? 0),
      );
