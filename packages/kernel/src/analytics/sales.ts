import type { Order } from '@wae/contract';

/** A sale counts when it was placed, with its whole total, refunded or not. */
export const isSale = (order: Pick<Order, 'status'>): boolean =>
   order.status !== 'CANCELLED';
