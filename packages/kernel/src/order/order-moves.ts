import type { Order } from '@wae/types';

export type OrderStatus = Order['status'];
export type OrderState = Pick<Order, 'status' | 'attentionReason'>;

/**
 *  PENDING ──record──→ RECORDED
 *   ↑   │
 *   │   │ cancel
 *   │   ↓
 *  CANCELLED
 *    restore
 */
export const ORDER_MOVES = {
   record: { from: 'PENDING', to: 'RECORDED' },
   cancel: { from: 'PENDING', to: 'CANCELLED' },
   restore: { from: 'CANCELLED', to: 'PENDING' },
} as const satisfies Record<string, { from: OrderStatus; to: OrderStatus }>;

export type OrderMove = keyof typeof ORDER_MOVES;

/** Pure, so the web app's buttons follow the same rules as the services. */
export function canMoveOrder(order: OrderState, move: OrderMove): boolean {
   if (order.status !== ORDER_MOVES[move].from) {
      return false;
   }

   // Someone has to look at the order before it gets a document.
   return move !== 'record' || order.attentionReason === null;
}
