import {
   deliveryMethodsTable,
   fulfillmentsTable,
   pickupPointsTable,
} from '@wae/db';
import { canMoveFulfillment } from '@wae/kernel';
import type { ChannelOrder, Fulfillment, Tx } from '@wae/types';
import { eq } from 'drizzle-orm';
import {
   createAddress,
   deleteAddress,
   updateAddress,
} from '../../services/save-address';
import { createContact, updateContact } from '../../services/save-contact';

type ChannelPickupPoint = NonNullable<
   ChannelOrder['delivery']['pickupPoint']
>;

/** Saves the delivery method; a new one has no product until staff choose it. */
async function saveDeliveryMethod(
   tx: Tx,
   channelId: string,
   { externalId, name }: ChannelOrder['delivery']['method'],
): Promise<string> {
   const [{ id }] = await tx
      .insert(deliveryMethodsTable)
      .values({ channelId, externalId, name })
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
      .values({ ...pickupPoint, addressId: await createAddress(tx, address) })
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

/** The status with the date we first saw it, as the channel doesn't send one. */
function statusValues(status: Fulfillment['status']) {
   const now = new Date();

   return {
      status,
      ...(status === 'SHIPPED' && { shippedAt: now }),
      ...(status === 'DELIVERED' && { deliveredAt: now }),
      ...(status === 'RETURNED' && { returnedAt: now }),
      ...(status === 'CANCELLED' && { cancelledAt: now }),
   };
}

/** Copies the shipping data, except a status our rules don't allow. */
export async function saveFulfillment(
   tx: Tx,
   order: { id: string; channelId: string },
   { delivery, recipient, fulfillmentStatus, externalId }: ChannelOrder,
): Promise<void> {
   const deliveryMethodId = await saveDeliveryMethod(
      tx,
      order.channelId,
      delivery.method,
   );
   const [stored] = await tx
      .select()
      .from(fulfillmentsTable)
      .where(eq(fulfillmentsTable.orderId, order.id));

   const pickupPointId =
      delivery.pickupPoint &&
      (await savePickupPoint(
         tx,
         stored?.pickupPointId ?? null,
         delivery.pickupPoint,
      ));
   const values = {
      deliveryMethodId,
      pickupPointId,
      packages: delivery.packages,
   };

   if (!stored) {
      await tx.insert(fulfillmentsTable).values({
         ...values,
         ...statusValues(fulfillmentStatus),
         orderId: order.id,
         recipientId: await createContact(tx, recipient),
      });
      return;
   }

   const allowed = canMoveFulfillment(stored.status, fulfillmentStatus);

   if (!allowed && stored.status !== fulfillmentStatus) {
      console.warn(
         `Order ${externalId}: ignored shipping status ${fulfillmentStatus}, it is already ${stored.status}.`,
      );
   }

   await updateContact(tx, stored.recipientId, recipient);
   await tx
      .update(fulfillmentsTable)
      .set({ ...values, ...(allowed && statusValues(fulfillmentStatus)) })
      .where(eq(fulfillmentsTable.id, stored.id));

   // Now delivered to the recipient's address instead.
   if (stored.pickupPointId && !pickupPointId) {
      await deletePickupPoint(tx, stored.pickupPointId);
   }
}
