import type { Fulfillment, ImportFailure, Order } from '@wae/contract';
import { RECORDED_STATUSES } from '@wae/contract';
import type { HandoverFacts } from './shipping-status';
import { isHandedOver } from './shipping-status';

export type OrderStatus = Order['status'];

/** A FullOrder fits. */
export type OrderState = Pick<Order, 'status'> & {
   fulfillment: Pick<Fulfillment, 'status' | 'deliveredAt'> | null;
   shipments: HandoverFacts['shipments'];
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

/** What keeps an order from making a move. */
export type MoveBlocker =
   /** The move doesn't start from its status. */
   | 'status'
   /** The channel's last change couldn't be saved: our copy is outdated. */
   | 'outdated'
   /** The channel removed every item, so there's nothing to record. */
   | 'empty'
   /** Shipping is suspended. */
   | 'on-hold'
   /** Staff mark the shipments, or clear the delivery, first. */
   | 'handed-over';

/** What keeps a pending order from being recorded. */
export function recordBlocker(
   order: Pick<OrderState, 'importFailure' | 'fulfillment'>,
): 'outdated' | 'empty' | 'on-hold' | null {
   // Staff can accept an outdated copy by dismissing the failure.
   if (order.importFailure && order.importFailure.dismissedAt === null) {
      return 'outdated';
   }

   switch (order.fulfillment?.status) {
      case 'CANCELLED':
         return 'empty';
      case 'SUSPENDED':
         return 'on-hold';
      default:
         return null;
   }
}

/**
 * Why the order can't make the move; null = it can. Pure, so the web app and
 * the services follow the same rules.
 */
export function moveBlocker(
   order: OrderState,
   move: OrderMove,
): MoveBlocker | null {
   if (order.status !== ORDER_MOVES[move].from) {
      return 'status';
   }

   switch (move) {
      case 'record':
         return recordBlocker(order);
      case 'cancel':
         return isHandedOver(order) ? 'handed-over' : null;
      case 'restore':
         return null;
   }
}

export const canMoveOrder = (order: OrderState, move: OrderMove): boolean =>
   moveBlocker(order, move) === null;
