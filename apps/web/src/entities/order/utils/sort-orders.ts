import type { OrderModel } from '../types';

const isPending = ({ original }: OrderModel) => original.status === 'PENDING';

/** Orders still to do first, the ones the buyer has waited for longest. */
const compareOrders = (a: OrderModel, b: OrderModel): number =>
   Number(isPending(b)) - Number(isPending(a)) ||
   a.original.placedAt.getTime() - b.original.placedAt.getTime();

/**
 * Adds loaded orders to a list the user is working in: shown ones keep their
 * places, even once recorded, and new ones follow the last pending order.
 */
export function mergeOrders(
   shownIds: Array<OrderModel['id']>,
   loaded: Array<OrderModel>,
): Array<OrderModel> {
   const loadedById = new Map(loaded.map((order) => [order.id, order]));
   const kept = shownIds.flatMap((id) => loadedById.get(id) ?? []);
   const keptIds = new Set(kept.map(({ id }) => id));
   const added = loaded
      .filter(({ id }) => !keptIds.has(id))
      .sort(compareOrders);
   const end = kept.findLastIndex(isPending) + 1;

   return [...kept.slice(0, end), ...added, ...kept.slice(end)];
}
