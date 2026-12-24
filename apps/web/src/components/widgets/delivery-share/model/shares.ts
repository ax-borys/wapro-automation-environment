import type { Overview } from '@wae/contract';

/** How many methods have a row of their own. */
export const LISTED_METHODS = 4;

export type Share = { name: string; orders: number; percent: number };

const ordersIn = (deliveries: Overview['deliveries']): number =>
   deliveries.reduce((sum, { orders }) => sum + orders, 0);

/**
 * The most used methods, and the rest together. The shares are of all orders.
 * Empty without orders.
 */
export function sharesOf(deliveries: Overview['deliveries']): Array<Share> {
   const total = ordersIn(deliveries);
   const others = ordersIn(deliveries.slice(LISTED_METHODS));

   return [
      ...deliveries.slice(0, LISTED_METHODS),
      ...(others ? [{ name: 'Other', orders: others }] : []),
   ].map(({ name, orders }) => ({
      name,
      orders,
      percent: Math.round((orders / total) * 100),
   }));
}
