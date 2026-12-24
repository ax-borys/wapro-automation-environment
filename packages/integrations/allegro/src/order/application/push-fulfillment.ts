import type {
   FulfillmentPush,
   PushedFulfillments,
   PushFulfillmentInput,
} from '@wae/contract';
import { chunk } from '@wae/lib';
import { obtainAccessToken } from '../../auth';
import type { SellerAccount } from '../../auth/utils/seller-account';
import { REQUESTS_AT_ONCE } from '../../core';
import {
   AllegroError,
   allegroStatusOf,
   describeWithCause,
   isRateLimited,
   isUnanswered,
} from '../../error';
import { store } from '../../store/store';
import { fetchFulfillmentStatus, setFulfillment } from '../api';
import type { AuthOptions } from '../api/headers';
import type { RawOrder } from '../types';

type AllegroStatus = RawOrder['fulfillment']['status'];
type SentStatus = NonNullable<FulfillmentPush['status']>;

const ALLEGRO_STATUSES = {
   PENDING: 'NEW',
   PREPARING: 'PROCESSING',
   READY: 'READY_FOR_SHIPMENT',
   SUSPENDED: 'SUSPENDED',
   SHIPPED: 'SENT',
   CANCELLED: 'CANCELLED',
} satisfies Record<SentStatus, AllegroStatus>;

/** Sent, and maybe further than WAE knows. */
const ON_ITS_WAY: ReadonlySet<AllegroStatus> = new Set([
   'SENT',
   'PICKED_UP',
   'RETURNED',
]);

/**
 * Allegro keeps a tracking number staff marked invalid, so it doesn't notice
 * when the number is valid again: the order has to be set to SENT. Not when
 * it's on its way already, or a picked up order would go back.
 */
async function sendStatus(
   auth: AuthOptions,
   orderId: string,
   status: SentStatus,
): Promise<void> {
   if (
      status === 'SHIPPED' &&
      ON_ITS_WAY.has(await fetchFulfillmentStatus(auth, orderId))
   ) {
      return;
   }

   await setFulfillment(auth, orderId, ALLEGRO_STATUSES[status]);
}

/**
 * A placeholder: staff can't add tracking numbers yet. Will send them with
 * POST /order/checkout-forms/{id}/shipments and return the ones Allegro took.
 */
const addTrackingNumbers = (_order: FulfillmentPush): Promise<Array<string>> =>
   Promise.resolve([]);

/**
 * Answers about the order itself, which would be the same next time. Others
 * pass or get fixed, e.g. a revoked token or a missing permission.
 */
const REFUSALS: ReadonlySet<number | undefined> = new Set([400, 404, 409, 422]);

/**
 * Sets the orders' shipping statuses on Allegro, a few at once. Tracking
 * numbers aren't sent: Allegro can only add one, not mark it invalid. Once
 * Allegro keeps asking for a break, or doesn't answer, the rest is left for the
 * next push.
 */
export async function pushFulfillment(
   account: SellerAccount,
   { orders }: PushFulfillmentInput,
): Promise<PushedFulfillments> {
   const result: PushedFulfillments = { pushed: [], failures: [] };
   const toSend: Array<{ order: FulfillmentPush; status: SentStatus }> = [];

   for (const order of orders) {
      const { externalId, status } = order;

      if (status) {
         toSend.push({ order, status });
      } else {
         result.pushed.push({
            externalId,
            status,
            addedTrackingNumbers: await addTrackingNumbers(order),
         });
      }
   }

   if (!toSend.length) {
      return result;
   }

   const { userAgent } = store.getState();
   const auth = { accessToken: await obtainAccessToken(account), userAgent };
   let mustStop = false;

   const push = async ({ order, status }: (typeof toSend)[number]) => {
      const { externalId } = order;

      try {
         const addedTrackingNumbers = await addTrackingNumbers(order);

         await sendStatus(auth, externalId, status);
         result.pushed.push({ externalId, status, addedTrackingNumbers });
      } catch (error) {
         if (!(error instanceof AllegroError)) {
            throw error;
         }

         mustStop ||= isRateLimited(error) || isUnanswered(error);
         result.failures.push({
            externalId,
            reason: describeWithCause(error),
            retryable: !REFUSALS.has(allegroStatusOf(error)),
         });
      }
   };

   for (const batch of chunk(toSend, REQUESTS_AT_ONCE)) {
      await Promise.all(batch.map((item) => push(item)));

      if (mustStop) {
         break;
      }
   }

   return result;
}
