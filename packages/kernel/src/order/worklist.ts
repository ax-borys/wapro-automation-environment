import type { FullOrder } from '@wae/contract';
import { isRecorded } from './order-moves';
import { UNSENT_STATUSES } from './shipping-status';
import { isTracked } from './tracking';

/**
 * Whether staff aren't done with the order: it's pending, has items to send, or
 * was recorded or cancelled since the given moment. `getWorklist()` of
 * `@wae/order` says the same in SQL.
 */
export const isOnWorklist = (
   order: Pick<
      FullOrder,
      'status' | 'recordedAt' | 'cancelledAt' | 'fulfillment' | 'trackedOrder'
   >,
   finishedSince: Date,
   now: Date = new Date(),
): boolean =>
   order.status === 'PENDING' ||
   [order.recordedAt, order.cancelledAt].some(
      (at) => at !== null && at >= finishedSince,
   ) ||
   (isRecorded(order.status) &&
      UNSENT_STATUSES.some((status) => status === order.fulfillment?.status) &&
      isTracked(order.trackedOrder, now));
