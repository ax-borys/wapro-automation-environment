import type { OrderModel } from '../types';

const isPending = ({ original }: OrderModel) => original.status === 'PENDING';

/** Orders still to do first, the ones the buyer has waited for longest. */
export const compareOrders = (a: OrderModel, b: OrderModel): number =>
   Number(isPending(b)) - Number(isPending(a)) ||
   a.original.placedAt.getTime() - b.original.placedAt.getTime();
