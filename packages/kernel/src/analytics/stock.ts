import type { OfferStock } from '@wae/contract';

/** With fewer days of stock than this, it's time to order. */
const LOW_STOCK_DAYS = 5;

/** A product linked to an offer. */
export type LinkedStock = {
   /** What WAPRO has. */
   stock: number;
   /** What pending orders still need of it. */
   reserved: number;
   /** How many pieces one unit of the offer takes, at least 1. */
   quantity: number;
};

/**
 * How many units of an offer can still be sold: as many as its scarcest product
 * allows. null = nothing is linked.
 */
export const availableStock = (items: Array<LinkedStock>): number | null =>
   items.length
      ? Math.max(
           0,
           Math.min(
              ...items.map(({ stock, reserved, quantity }) =>
                 Math.floor((stock - reserved) / quantity),
              ),
           ),
        )
      : null;

/**
 * How many whole days the stock lasts at the pace of the last `days`. null = no
 * stock known, or nothing sold.
 */
export const daysOfStock = (
   stock: number | null,
   unitsSold: number,
   days: number,
): number | null =>
   stock === null || unitsSold === 0
      ? null
      : // Not divided by the pace: that is rarely a round number.
        Math.floor((stock * days) / unitsSold);

/** Out of stock or running out. */
export const isLowStock = ({
   stock,
   daysLeft,
}: Pick<OfferStock, 'stock' | 'daysLeft'>): boolean =>
   stock === 0 ||
   (stock !== null && daysLeft !== null && daysLeft < LOW_STOCK_DAYS);
