import * as allegro from '@wae/allegro';
import * as v from 'valibot';
import type { Tx } from '@wae/types';
import {
   addressSchema,
   customerSchema,
   deliverySchema,
   recipientSchema,
} from '@wae/types';
import {
   obtainDeliveries,
   obtainOrderInputSchema,
   obtainOrders,
   obtainRecipients,
} from '@wae/order';
import { obtainAddresses } from '@wae/address';
import { obtainCustomers } from '@wae/customer';
import { syncOffers } from '@wae/offer';

export type AllegroOrder = Awaited<
   ReturnType<typeof allegro.pullProcessingOrdersSince>
>[string]['orders'][number];

/** Indexes entities by the clientTag (the Allegro order id) they were created for. */
function byClientTag<T extends { clientTag: string | null }>(
   entities: Array<T>,
): Map<string | null, T> {
   return new Map(entities.map((entity) => [entity.clientTag, entity]));
}

/**
 * Saves orders pulled from Allegro with their offers, customers, recipients, deliveries
 * and addresses. Orders that already exist are left as they are.
 */
export async function saveAllegroOrders(
   tx: Tx,
   allegroOrders: Array<AllegroOrder>,
) {
   if (!allegroOrders.length) {
      return;
   }

   await syncOffers(tx, allegro.extractInvolvedOffersFromOrders(allegroOrders));

   const customerAddresses = byClientTag(
      await obtainAddresses(
         tx,
         allegroOrders.flatMap((order) =>
            order.customer.address ? [order.customer.address] : [],
         ),
      ),
   );

   const customers = byClientTag(
      await obtainCustomers(
         tx,
         allegroOrders.map((order) => ({
            ...order.customer,
            addressId: order.customer.address
               ? (customerAddresses.get(order.clientTag)?.id ?? null)
               : null,
         })),
      ),
   );

   const recipientAddresses = byClientTag(
      await obtainAddresses(
         tx,
         allegroOrders.map((order) => order.recipient.address),
      ),
   );

   const recipients = byClientTag(
      await obtainRecipients(
         tx,
         allegroOrders.map((order) => ({
            ...order.recipient,
            addressId: v.parse(
               addressSchema,
               recipientAddresses.get(order.clientTag),
            ).id,
         })),
      ),
   );

   const deliveryAddresses = byClientTag(
      await obtainAddresses(
         tx,
         allegroOrders.map((order) => order.delivery.address),
      ),
   );

   const deliveries = byClientTag(
      await obtainDeliveries(
         tx,
         allegroOrders.map((order) => ({
            ...order.delivery,
            addressId: v.parse(
               addressSchema,
               deliveryAddresses.get(order.clientTag),
            ).id,
         })),
      ),
   );

   const ordersInput = v.parse(
      v.pipe(v.array(obtainOrderInputSchema), v.nonEmpty()),
      allegroOrders.map((order) => ({
         ...order,
         customerId: v.parse(customerSchema, customers.get(order.clientTag)).id,
         recepientId: v.parse(recipientSchema, recipients.get(order.clientTag))
            .id,
         deliveryId: v.parse(deliverySchema, deliveries.get(order.clientTag))
            .id,
      })),
   );

   await obtainOrders(tx, ordersInput);
}
