import type {
   FullOrder,
   FullPosition,
   ImportFailure,
   Task,
} from '@wae/contract';
import { chargedQuantityOf, isMissingProduct } from './charged-positions';
import { contactNameOf } from './contact-name';
import { isRecorded, recordBlocker } from './order-moves';
import { leftQuantity, sentQuantity } from './parcels';
import { isRefundNeeded, refundNeededQuantity } from './refunds';
import { isBeforeShipping } from './shipping-status';
import { isTracked } from './tracking';

/** The positions with something to do, and how many items of each. */
const itemsOfTask = (
   positions: Array<FullPosition>,
   quantityOf: (position: FullPosition) => number,
): Task['items'] =>
   positions.flatMap((position) => {
      const quantity = quantityOf(position);

      return quantity > 0 ? [{ title: position.title, quantity }] : [];
   });

const productsIn = (order: FullOrder) =>
   order.positions.filter(({ kind }) => kind === 'PRODUCT');

type Work = Pick<Task, 'kind' | 'items' | 'waitingSinceAt'>;

/** What a pending order needs before it's recorded. null = it's blocked. */
function recordingWork(order: FullOrder): Work | null {
   if (order.status !== 'PENDING' || recordBlocker(order) !== null) {
      return null;
   }

   const unlinked = order.positions.filter((p) => isMissingProduct(p));
   const waitingSinceAt = order.placedAt;

   if (unlinked.length) {
      return {
         kind: 'unlinked',
         items: itemsOfTask(unlinked, chargedQuantityOf),
         waitingSinceAt,
      };
   }

   return {
      kind: order.requiredDocumentType === 'INVOICE' ? 'invoice' : 'receipt',
      items: itemsOfTask(productsIn(order), leftQuantity),
      waitingSinceAt,
   };
}

function refundWork(order: FullOrder): Work | null {
   if (!isRefundNeeded(order)) {
      return null;
   }

   return {
      kind: 'refund',
      items: itemsOfTask(
         order.positions.filter(({ unitPrice }) => unitPrice > 0),
         (position) => refundNeededQuantity(order, position),
      ),
      waitingSinceAt: order.sourceCancelledAt ?? order.sourceUpdatedAt,
   };
}

/** Whether the shipping status leaves room for another parcel. */
function isWaitingForParcel({ fulfillment }: FullOrder): boolean {
   const status = fulfillment?.status;

   return (
      status !== undefined &&
      status !== 'SUSPENDED' &&
      (isBeforeShipping(status) || status === 'PARTIALLY_SHIPPED')
   );
}

function sendingWork(order: FullOrder, now: Date): Work | null {
   if (
      !isRecorded(order.status) ||
      order.recordedAt === null ||
      !isWaitingForParcel(order) ||
      !isTracked(order.trackedOrder, now)
   ) {
      return null;
   }

   const items = itemsOfTask(
      productsIn(order),
      // What the channel cancelled mustn't be sent.
      (position) =>
         leftQuantity(position) -
         sentQuantity(order, position) -
         refundNeededQuantity(order, position),
   );

   return items.length
      ? { kind: 'send', items, waitingSinceAt: order.recordedAt }
      : null;
}

/**
 * What staff have to do with the order: at most one thing while it's pending,
 * then maybe a refund and a parcel at once. A failed update isn't here: that's
 * a task of its own, see `taskOfFailure()`.
 */
export const tasksOf = (order: FullOrder, now: Date): Array<Task> =>
   [recordingWork(order), refundWork(order), sendingWork(order, now)].flatMap(
      (work) =>
         work
            ? {
                 ...work,
                 id: order.id,
                 orderId: order.id,
                 buyer: contactNameOf(order.buyer),
                 reason: null,
              }
            : [],
   );

/** The task of a failure that staff haven't dismissed. */
export const taskOfFailure = ({
   id,
   reason,
   createdAt,
   orderId,
}: Pick<ImportFailure, 'id' | 'reason' | 'createdAt'> & {
   /** null = the order isn't in WAE. */
   orderId: string | null;
}): Task => ({
   id,
   kind: 'failure',
   orderId,
   buyer: null,
   items: [],
   reason,
   waitingSinceAt: createdAt,
});
