import {
   deliveryMethodsTable,
   fulfillmentsTable,
   pickupPointsTable,
} from '@wae/db';
import type {
   ChannelOrder,
   Fulfillment,
} from '@wae/contract';
import type { Tx } from '@wae/db';
import { isHandedOver, refundStatusOf } from '@wae/kernel';
import { newId } from '@wae/lib';
import { eq } from 'drizzle-orm';
import type { OrderFacts } from '../../services/order-facts';
import {
   createAddress,
   deleteAddress,
   updateAddress,
} from '../../services/save-address';
import { createContact, updateContact } from '../../services/save-contact';

type ChannelPickupPoint = NonNullable<
   ChannelOrder['delivery']['pickupPoint']
>;

/** Saves the delivery method; a new one has no product until staff map it. */
export async function saveDeliveryMethod(
   tx: Tx,
   channelId: string,
   { externalId, name }: ChannelOrder['delivery']['method'],
): Promise<string> {
   const [{ id }] = await tx
      .insert(deliveryMethodsTable)
      .values({ id: newId(), channelId, externalId, name })
      .onConflictDoUpdate({
         target: [
            deliveryMethodsTable.channelId,
            deliveryMethodsTable.externalId,
         ],
         set: { name },
      })
      .returning({ id: deliveryMethodsTable.id });

   return id;
}

/** Changes the pickup point in place, if there is one: it's never shared. */
async function savePickupPoint(
   tx: Tx,
   storedId: string | null,
   { address, ...pickupPoint }: ChannelPickupPoint,
): Promise<string> {
   if (storedId) {
      const [{ addressId }] = await tx
         .update(pickupPointsTable)
         .set(pickupPoint)
         .where(eq(pickupPointsTable.id, storedId))
         .returning({ addressId: pickupPointsTable.addressId });

      await updateAddress(tx, addressId, address);

      return storedId;
   }

   const [{ id }] = await tx
      .insert(pickupPointsTable)
      .values({
         ...pickupPoint,
         id: newId(),
         addressId: await createAddress(tx, address),
      })
      .returning({ id: pickupPointsTable.id });

   return id;
}

async function deletePickupPoint(tx: Tx, id: string): Promise<void> {
   const [{ addressId }] = await tx
      .delete(pickupPointsTable)
      .where(eq(pickupPointsTable.id, id))
      .returning({ addressId: pickupPointsTable.addressId });

   await deleteAddress(tx, addressId);
}

/**
 * A new order's fulfillment. Its status is PENDING until the channel's status
 * is applied (saveChannelStatus) and the order is settled.
 */
export async function createFulfillment(
   tx: Tx,
   orderId: string,
   { delivery, recipient }: ChannelOrder,
   deliveryMethodId: string,
): Promise<void> {
   await tx.insert(fulfillmentsTable).values({
      id: newId(),
      orderId,
      status: 'PENDING',
      recipientId: await createContact(tx, recipient),
      deliveryMethodId,
      pickupPointId:
         delivery.pickupPoint &&
         (await savePickupPoint(tx, null, delivery.pickupPoint)),
      packages: delivery.packages,
   });
}

/** Copies where the items go. Only until something is handed over. */
export async function updateFulfillment(
   tx: Tx,
   stored: Fulfillment,
   { delivery, recipient }: ChannelOrder,
   deliveryMethodId: string,
): Promise<void> {
   const pickupPointId =
      delivery.pickupPoint &&
      (await savePickupPoint(tx, stored.pickupPointId, delivery.pickupPoint));

   await updateContact(tx, stored.recipientId, recipient);
   await tx
      .update(fulfillmentsTable)
      .set({ deliveryMethodId, pickupPointId, packages: delivery.packages })
      .where(eq(fulfillmentsTable.id, stored.id));

   // Now delivered to the recipient's address instead.
   if (stored.pickupPointId && !pickupPointId) {
      await deletePickupPoint(tx, stored.pickupPointId);
   }
}

/**
 * "Last seen": the channel's status is taken only when it differs from what
 * the channel showed last time, nothing is handed over and the order is still
 * open. Otherwise WAE's status stays, even one staff changed since.
 */
export async function saveChannelStatus(
   tx: Tx,
   order: OrderFacts,
   status: ChannelOrder['fulfillmentStatus'],
): Promise<void> {
   const { fulfillment } = order;

   // null = a status WAE doesn't follow, e.g. Allegro's SENT. CANCELLED has
   // rules of its own: applyChannelCancellation().
   if (
      !fulfillment ||
      status === null ||
      status === 'CANCELLED' ||
      status === fulfillment.channelStatus
   ) {
      return;
   }

   // This pull may have refunded the rest of the order.
   const orderStatus = refundStatusOf(order);
   const applies =
      orderStatus !== 'CANCELLED' &&
      orderStatus !== 'REFUNDED' &&
      !isHandedOver(order);

   await tx
      .update(fulfillmentsTable)
      .set({ channelStatus: status, ...(applies && { status }) })
      .where(eq(fulfillmentsTable.id, fulfillment.id));
}
