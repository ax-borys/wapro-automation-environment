import { describeIssues, parseChannelOrders } from '@wae/kernel';
import type { PulledOrders, PullOrdersInput } from '@wae/contract';
import * as v from 'valibot';
import { obtainAccessToken } from '../../auth';
import { getOffersById } from '../../offer';
import type { User } from '../../store/store';
import { store } from '../../store/store';
import { fetchOrders } from '../api';
import { isCancelled, mapOrder } from '../mappers/map-order';
import { rawOrderSchema } from '../schema';
import type { RawOrder, UncheckedOrder } from '../types';

type Failures = PulledOrders['failures'];
type FulfillmentStatus = RawOrder['fulfillment']['status'];

const READY: ReadonlySet<FulfillmentStatus> = new Set([
   'READY_FOR_SHIPMENT',
   'READY_FOR_PICKUP',
   'SENT',
   'PICKED_UP',
]);

/** May still become ready, unlike a returned order. */
const WAITING: ReadonlySet<FulfillmentStatus> = new Set([
   'NEW',
   'PROCESSING',
   'SUSPENDED',
]);

const earliest = (dates: Array<Date>) =>
   new Date(Math.min(...dates.map((date) => date.getTime())));

const latest = (dates: Array<Date>) =>
   new Date(Math.max(...dates.map((date) => date.getTime())));

const updateDates = (orders: Array<UncheckedOrder>) =>
   orders.map((order) => new Date(order.updatedAt));

/** Splits what Allegro sent into orders we can read and the others. */
function readOrders(uncheckedOrders: Array<UncheckedOrder>) {
   const readable: Array<RawOrder> = [];
   const failures: Failures = [];

   for (const order of uncheckedOrders) {
      const result = v.safeParse(rawOrderSchema, order);

      if (result.success) {
         readable.push(result.output);
      } else {
         failures.push({
            externalId: order.id,
            reason: describeIssues(result.issues),
         });
      }
   }

   return { readable, failures };
}

/**
 * Pulls one account's orders that are ready or cancelled, and every change to
 * the saved ones that aren't recorded yet. Saves nothing.
 */
export async function pullOrders(
   userName: User['name'],
   { cursor, savedOrders }: PullOrdersInput,
): Promise<PulledOrders> {
   const { userAgent, initialCursorUpdatedAtIsoDate } = store.getState();
   const accessToken = await obtainAccessToken(userName);
   const pulledUntil = new Date(cursor ?? initialCursorUpdatedAtIsoDate);
   const pendingOrders = savedOrders.filter(({ status }) => status === 'PENDING');

   const fetchedOrders = await fetchOrders(
      { accessToken, userAgent },
      {
         statuses: ['READY_FOR_PROCESSING', 'CANCELLED'],
         // Starts at the oldest pending order, because Allegro doesn't change
         // updatedAt when the seller edits a note.
         updatedSince: earliest([
            pulledUntil,
            ...pendingOrders.map((order) => order.sourceUpdatedAt),
         ]),
      },
   );
   const recordedIds = new Set(
      savedOrders
         .filter(({ status }) => status === 'RECORDED')
         .map((order) => order.externalId),
   );
   const { readable, failures: unreadable } = readOrders(
      fetchedOrders.filter(({ id }) => !recordedIds.has(id)),
   );

   const savedIds = new Set(savedOrders.map((order) => order.externalId));
   const wanted = readable.filter(
      (order) =>
         savedIds.has(order.id) ||
         isCancelled(order) ||
         READY.has(order.fulfillment.status),
   );
   const wantedIds = new Set(wanted.map((order) => order.id));
   const waiting = readable.filter(
      (order) =>
         !wantedIds.has(order.id) && WAITING.has(order.fulfillment.status),
   );

   const offers = await getOffersById(
      userName,
      wanted.flatMap((order) => order.lineItems.map(({ offer }) => offer.id)),
   );
   const offersById = new Map(offers.map((offer) => [offer.externalId, offer]));
   const parsed = parseChannelOrders(
      wanted.map((order) => mapOrder(order, offersById)),
   );

   // Cancelled before we saved it and not even complete, e.g. because the buyer
   // never chose a delivery: there's nothing to do about it.
   const ignoredIds = new Set(
      wanted
         .filter((order) => isCancelled(order) && !savedIds.has(order.id))
         .map((order) => order.id),
   );
   const failures = [
      ...unreadable,
      ...parsed.failures.filter(({ externalId }) => !ignoredIds.has(externalId)),
   ];

   const heldIds = new Set([
      ...waiting.map((order) => order.id),
      ...failures.map(({ externalId }) => externalId),
   ]);
   const nextCursor = heldIds.size
      ? earliest(updateDates(fetchedOrders.filter(({ id }) => heldIds.has(id))))
      : latest([pulledUntil, ...updateDates(fetchedOrders)]);

   return {
      orders: parsed.orders,
      failures,
      offers,
      nextCursor: nextCursor.toISOString(),
   };
}
