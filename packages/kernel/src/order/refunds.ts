import type {
   Fulfillment,
   Order,
   Payment,
   Position,
   Refund,
} from '@wae/contract';
import { formatGrosze } from '@wae/lib';

/**
 * Everything the refund rules follow from. A FullOrder fits. The total is what
 * was charged for items and delivery. A position's quantity also counts items
 * removed before the order was recorded; its chargedQuantity doesn't.
 */
export type RefundFacts = Pick<Order, 'status' | 'total'> & {
   positions: Array<Pick<Position, 'id' | 'chargedQuantity' | 'unitPrice'>>;
   payments: Array<Pick<Payment, 'status' | 'amount'>>;
   refunds: Array<Pick<Refund, 'positionId' | 'amount'>>;
};

export type NewRefund = Pick<Refund, 'positionId' | 'amount'>;

const sum = (values: Array<number>) => values.reduce((a, b) => a + b, 0);

const refundedFor = (facts: RefundFacts, positionId: string) =>
   sum(
      facts.refunds
         .filter((r) => r.positionId === positionId)
         .map((r) => r.amount),
   );

/** Item and delivery refunds; compensation doesn't count. */
const refundedForPositions = (facts: RefundFacts) =>
   sum(facts.refunds.filter((r) => r.positionId !== null).map((r) => r.amount));

/** What the buyer was charged; nothing before the order is recorded. */
const amountOf = (position: RefundFacts['positions'][number]) =>
   (position.chargedQuantity ?? 0) * position.unitPrice;

/** Only a recorded order can be refunded; a pending one is cancelled. */
export const canRefund = (facts: Pick<Order, 'status'>) =>
   facts.status === 'RECORDED' || facts.status === 'PARTIALLY_REFUNDED';

type PositionAmount = RefundFacts['positions'][number];

/** What can still be refunded for one item row or delivery, in grosze. */
export const refundLeftFor = (facts: RefundFacts, position: PositionAmount) =>
   Math.max(
      0,
      Math.min(
         amountOf(position) - refundedFor(facts, position.id),
         facts.total - refundedForPositions(facts),
      ),
   );

/** What can still be given as compensation, in grosze. */
export function compensationLeft(facts: RefundFacts): number {
   const paid = sum(
      facts.payments.filter((p) => p.status === 'PAID').map((p) => p.amount),
   );
   const compensated = sum(
      facts.refunds.filter((r) => r.positionId === null).map((r) => r.amount),
   );

   return Math.max(0, paid - refundedForPositions(facts) - compensated);
}

/**
 * Why the refund can't be saved, or null. The caps:
 * - one position: what was charged for it;
 * - items and delivery together: the order's total;
 * - compensation: what was paid, minus the item and delivery refunds.
 */
export function refundProblem(
   facts: RefundFacts,
   refund: NewRefund,
): string | null {
   if (!canRefund(facts)) {
      return `A ${facts.status} order can't be refunded`;
   }

   if (refund.positionId === null) {
      const left = compensationLeft(facts);

      return refund.amount > left
         ? `Compensation can be at most ${formatGrosze(left)}`
         : null;
   }

   const position = facts.positions.find((p) => p.id === refund.positionId);

   if (!position) {
      return 'The position belongs to another order';
   }

   const left = refundLeftFor(facts, position);

   return refund.amount > left
      ? `This position can be refunded at most ${formatGrosze(left)} more`
      : null;
}

/**
 * Items the channel no longer has that WAE neither removed nor refunded, and
 * staff didn't restore. Null sourceQuantity (a delivery) = the channel doesn't say.
 */
export const refundNeededQuantity = (
   position: Pick<
      Position,
      | 'quantity'
      | 'sourceQuantity'
      | 'removedQuantity'
      | 'restoredQuantity'
      | 'refundedQuantity'
   >,
) =>
   position.sourceQuantity === null
      ? 0
      : Math.max(
           0,
           position.quantity -
              position.sourceQuantity -
              position.removedQuantity -
              position.restoredQuantity -
              position.refundedQuantity,
        );

type RefundConfirmationFacts = {
   shipments: Array<unknown>;
   fulfillment: Pick<Fulfillment, 'deliveredAt'> | null;
};

/**
 * Whether staff have to confirm refunds of what the channel removes: the order
 * has a shipment, valid or not, or was delivered without one.
 */
export const staffConfirmRefund = (order: RefundConfirmationFacts) =>
   order.shipments.length > 0 || Boolean(order.fulfillment?.deliveredAt);

/**
 * "Refund needed": the channel removed items, and staff have to confirm the
 * refund. It follows from the facts: a refund clears it, and so does the
 * channel putting the items back. Free items have nothing to refund.
 */
export const isRefundNeeded = (
   order: Pick<Order, 'status'> &
      RefundConfirmationFacts & {
         positions: Array<
            Parameters<typeof refundNeededQuantity>[0] &
               Pick<Position, 'unitPrice'>
         >;
      },
) =>
   canRefund(order) &&
   staffConfirmRefund(order) &&
   order.positions.some(
      (position) =>
         position.unitPrice > 0 && refundNeededQuantity(position) > 0,
   );

/** The order status the refunds lead to. Compensation doesn't change it. */
export function refundStatusOf(facts: RefundFacts): Order['status'] {
   if (!canRefund(facts) && facts.status !== 'REFUNDED') {
      return facts.status;
   }

   const refunded = refundedForPositions(facts);

   // Nothing refunded is never "fully", even with nothing to pay for.
   if (refunded === 0) {
      return 'RECORDED';
   }

   return refunded >= facts.total ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
}
