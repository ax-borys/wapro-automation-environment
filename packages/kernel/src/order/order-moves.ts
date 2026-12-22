import type { Fulfillment, ImportFailure, Order } from '@wae/contract';
import { RECORDED_STATUSES } from '@wae/contract';
import { HANDED_OVER_STATUSES } from './shipping-status';

export type OrderStatus = Order['status'];

/** A FullOrder fits. */
export type OrderState = Pick<Order, 'status'> & {
   fulfillment: Pick<Fulfillment, 'status'> | null;
   importFailure: Pick<ImportFailure, 'dismissedAt'> | null;
};

/**
 *  PENDING ──record──→ RECORDED ──refund──→ PARTIALLY_REFUNDED ──→ REFUNDED
 *   ↑   │
 *   │   │ cancel
 *   │   ↓
 *  CANCELLED
 *    restore
 *
 * Refunds aren't moves: the refunds decide the status (refundStatusOf).
 */
export const ORDER_MOVES = {
   record: { from: 'PENDING', to: 'RECORDED' },
   cancel: { from: 'PENDING', to: 'CANCELLED' },
   restore: { from: 'CANCELLED', to: 'PENDING' },
} as const satisfies Record<string, { from: OrderStatus; to: OrderStatus }>;

export type OrderMove = keyof typeof ORDER_MOVES;

/** Whether the order's document has been issued, refunded since or not. */
export const isRecorded = (status: OrderStatus) =>
   RECORDED_STATUSES.some((s) => s === status);

/** Whether the order already made the move, so repeating it changes nothing. */
export const isMoveDone = (status: OrderStatus, move: OrderMove) =>
   move === 'record' ? isRecorded(status) : status === ORDER_MOVES[move].to;

/**
 * Shipping statuses that keep a pending order from being recorded: it's on
 * hold, or the channel removed all its items, so there is nothing to record.
 */
export const UNRECORDABLE_SHIPPING = [
   'SUSPENDED',
   'CANCELLED',
] as const satisfies ReadonlyArray<Fulfillment['status']>;

const isHandedOverStatus = (status: Fulfillment['status'] | undefined) =>
   HANDED_OVER_STATUSES.some((s) => s === status);

/** Pure, so the web app's buttons follow the same rules as the services. */
export function canMoveOrder(order: OrderState, move: OrderMove): boolean {
   if (order.status !== ORDER_MOVES[move].from) {
      return false;
   }

   const shipping = order.fulfillment?.status;

   switch (move) {
      case 'record':
         // Not while our copy is outdated, unless staff accepted it.
         return (
            (order.importFailure === null ||
               order.importFailure.dismissedAt !== null) &&
            !UNRECORDABLE_SHIPPING.some((s) => s === shipping)
         );
      case 'cancel':
         // Staff mark the shipments, or clear the delivery, first.
         return !isHandedOverStatus(shipping);
      case 'restore':
         return true;
   }
}
