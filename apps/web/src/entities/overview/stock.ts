import type { OfferSales } from './types';

/** With fewer days of stock than this, it's time to order. */
const LOW_STOCK_DAYS = 5;

type Stock = Pick<OfferSales, 'stock' | 'daysLeft'>;

export const isSoldOut = ({ stock }: Stock): boolean => stock <= 0;

export const isRunningOut = (offer: Stock): boolean =>
   !isSoldOut(offer) &&
   offer.daysLeft !== null &&
   offer.daysLeft < LOW_STOCK_DAYS;
