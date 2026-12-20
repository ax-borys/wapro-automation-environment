import type { OrderModel } from '@/entities/order';

/** Marks the element wrapping an order in the list, so it can be found by order id. */
export const ORDER_ID_ATTRIBUTE = 'data-order-id';

export const findOrderElement = (
   container: HTMLElement | null,
   orderId: OrderModel['id'],
) =>
   container?.querySelector<HTMLElement>(
      `[${ORDER_ID_ATTRIBUTE}="${orderId}"]`,
   ) ?? null;
