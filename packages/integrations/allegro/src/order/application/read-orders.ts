import type { PulledOrders } from '@wae/contract';
import { describeIssues, parseChannelOrders } from '@wae/kernel';
import { chunk } from '@wae/lib';
import * as v from 'valibot';
import { AllegroError } from '../../error';
import { getOffersById } from '../../offer';
import type { User } from '../../store/store';
import { fetchShipments } from '../api';
import type { AuthOptions } from '../api/headers';
import { mapOrder } from '../mappers/map-order';
import { rawOrderSchema } from '../schema';
import type { RawOrder, RawShipment, UncheckedOrder } from '../types';

type Failure = PulledOrders['failures'][number];

/** Keeps us well below Allegro's 50 requests a second. */
const SHIPMENT_REQUESTS_AT_ONCE = 5;

const failureOf = (order: UncheckedOrder, reason: string): Failure => ({
   externalId: order.id,
   sourceUpdatedAt: new Date(order.updatedAt),
   cancelled: order.status === 'CANCELLED',
   reason,
});

/** Splits what Allegro sent into orders we can read and the others. */
function checkOrders(uncheckedOrders: Array<UncheckedOrder>) {
   const readable: Array<RawOrder> = [];
   const failures: Array<Failure> = [];

   for (const order of uncheckedOrders) {
      const result = v.safeParse(rawOrderSchema, order);

      if (result.success) {
         readable.push(result.output);
      } else {
         failures.push(failureOf(order, describeIssues(result.issues)));
      }
   }

   return { readable, failures };
}

/** Statuses of an order that isn't on its way yet. */
const BEFORE_SENDING: ReadonlySet<RawOrder['fulfillment']['status']> = new Set(
   ['NEW', 'PROCESSING', 'READY_FOR_SHIPMENT', 'SUSPENDED'],
);

/**
 * Allegro says how many items have a parcel, which saves most requests. Once
 * an order is sent that isn't enough: removing the item a parcel holds may
 * leave none that were sent, though the parcel is still there.
 */
const mayHaveShipments = ({ fulfillment }: RawOrder) =>
   fulfillment.shipmentSummary?.lineItemsSent !== 'NONE' ||
   !BEFORE_SENDING.has(fulfillment.status);

/**
 * Adds the parcels. An order whose parcels can't be read is a failure, not an
 * order without parcels: WAE would take that for parcels that were removed.
 */
async function addShipments(auth: AuthOptions, orders: Array<RawOrder>) {
   const complete: Array<{ order: RawOrder; shipments: Array<RawShipment> }> =
      [];
   const failures: Array<Failure> = [];

   const add = async (order: RawOrder) => {
      try {
         const shipments = mayHaveShipments(order)
            ? await fetchShipments(auth, order.id)
            : [];

         complete.push({ order, shipments });
      } catch (error) {
         if (!(error instanceof AllegroError)) {
            throw error;
         }

         const cause = error.cause instanceof Error ? error.cause.message : '';

         failures.push(failureOf(order, `${error.message} ${cause}`.trim()));
      }
   };

   for (const batch of chunk(orders, SHIPMENT_REQUESTS_AT_ONCE)) {
      await Promise.all(batch.map((order) => add(order)));
   }

   return { complete, failures };
}

/**
 * Turns what Allegro sent into channel orders, with their parcels and offers.
 * One order that can't be used never blocks the others.
 */
export async function readOrders(
   userName: User['name'],
   auth: AuthOptions,
   uncheckedOrders: Array<UncheckedOrder>,
   recordedIds: ReadonlySet<string> = new Set(),
): Promise<PulledOrders> {
   const checked = checkOrders(uncheckedOrders);
   const { complete, failures } = await addShipments(auth, checked.readable);

   // A recorded order's titles and images are frozen.
   const offers = await getOffersById(
      userName,
      complete
         .filter(({ order }) => !recordedIds.has(order.id))
         .flatMap(({ order }) => order.lineItems.map(({ offer }) => offer.id)),
   );
   const offersById = new Map(offers.map((offer) => [offer.externalId, offer]));
   const parsed = parseChannelOrders(
      complete.map(({ order, shipments }) =>
         mapOrder(order, shipments, offersById),
      ),
      recordedIds,
   );

   return {
      ...parsed,
      failures: [...checked.failures, ...failures, ...parsed.failures],
      offers,
   };
}
