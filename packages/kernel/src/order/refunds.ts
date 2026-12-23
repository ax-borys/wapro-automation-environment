import type {
   Order,
   Payment,
   Position,
   Refund,
} from '@wae/contract';
import { formatGrosze } from '@wae/lib';
import { leftQuantity } from './parcels';

/**
 * Everything the refund rules follow from. A FullOrder fits. The total is what
 * was charged for items and delivery. A position's quantity also counts items
 * removed before the order was recorded; its chargedQuantity doesn't.
 */
export type RefundFacts = Pick<Order, 'status' | 'total'> & {
   positions: Array<Pick<Position, 'id' | 'chargedQuantity' | 'unitPrice'>>;
   payments: Array<Pick<Payment, 'status' | 'amount'>>;
   refunds: Array<Pick<Refund, 'positionId' | 'amount' | 'quantity'>>;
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

/**
 * What wasn't given back yet for items that are refunded already, in grosze: an
 * item can be refunded in parts. The next part is a refund of 0 more items.
 */
export function refundedItemsLeft(
   facts: Pick<RefundFacts, 'refunds'>,
   { id, unitPrice }: Pick<Position, 'id' | 'unitPrice'>,
): number {
   const refunds = facts.refunds.filter((r) => r.positionId === id);

   return Math.max(
      0,
      sum(refunds.map((r) => r.quantity ?? 0)) * unitPrice -
         sum(refunds.map((r) => r.amount)),
   );
}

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

/** What says which items were refunded. A FullOrder fits. */
export type RefundedFacts = Pick<Order, 'status'> & Pick<RefundFacts, 'refunds'>;

/**
 * How many of the position's items were refunded, sent or not. A fully refunded
 * order has nothing left to pay for, so its free items count too.
 */
export const refundedQuantity = (
   order: RefundedFacts,
   position: Pick<Position, 'id' | 'kind' | 'chargedQuantity'>,
): number => {
   if (position.kind !== 'PRODUCT') {
      return 0;
   }

   return order.status === 'REFUNDED'
      ? (position.chargedQuantity ?? 0)
      : sum(
           order.refunds
              .filter((r) => r.positionId === position.id)
              .map((r) => r.quantity ?? 0),
        );
};

/** How many of the position's items can still be refunded. */
export const refundableQuantity = (
   order: RefundedFacts,
   position: Pick<Position, 'id' | 'kind' | 'chargedQuantity'>,
): number =>
   Math.max(
      0,
      (position.chargedQuantity ?? 0) - refundedQuantity(order, position),
   );

/**
 * Items the channel cancelled that the order still holds, and staff didn't
 * choose to keep: on the document and not refunded, or before recording in a
 * parcel. Null sourceQuantity (a delivery) = the channel doesn't say.
 */
export const refundNeededQuantity = (
   order: RefundedFacts,
   position: Pick<
      Position,
      | 'id'
      | 'kind'
      | 'quantity'
      | 'sourceQuantity'
      | 'removedQuantity'
      | 'restoredQuantity'
      | 'chargedQuantity'
   >,
): number =>
   position.sourceQuantity === null
      ? 0
      : Math.max(
           0,
           (position.chargedQuantity ?? leftQuantity(position)) -
              position.sourceQuantity -
              position.restoredQuantity -
              refundedQuantity(order, position),
        );

/**
 * "Refund needed": the channel removed items, or cancelled the order, after it
 * was recorded. Only staff refund. It follows from the facts: a refund clears
 * it, and so do staff keeping the items and the channel putting them back. Free
 * items have nothing to refund.
 */
export const isRefundNeeded = (
   order: RefundedFacts & {
      positions: Array<
         Parameters<typeof refundNeededQuantity>[1] &
            Pick<Position, 'unitPrice'>
      >;
   },
) =>
   canRefund(order) &&
   order.positions.some(
      (position) =>
         position.unitPrice > 0 && refundNeededQuantity(order, position) > 0,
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
