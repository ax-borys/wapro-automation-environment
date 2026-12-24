import {
   addressesTable,
   channelsTable,
   contactsTable,
   deliveryMethodsTable,
   fulfillmentsTable,
   invoicesTable,
   itemsTable,
   offersTable,
   ordersTable,
   paymentsTable,
   pickupPointsTable,
   positionsTable,
   productsTable,
   receiptsTable,
} from '@wae/db';
import type { Db, Tx } from '@wae/db';
import { orderTotalOf } from '@wae/kernel';
import { newId, runtimeError } from '@wae/lib';
import type { Seller } from './find-only-seller';
import { readOldTables } from './old-tables';
import type { OldTables } from './old-tables';

/** The old app's "offer" for every paid delivery. */
const DELIVERY_OFFER = 'delivery';

/** Small like the adapter's pictures, or null instead of a placeholder. */
const imageOf = (imgSrc: string) =>
   /^https:\/\/(?:placehold\.co|placeholder\.com)\//.test(imgSrc)
      ? null
      : imgSrc.replace('/original/', '/s128b/');

/** Gets a row other rows point to: a missing one means a broken database. */
function pick<Key, Value>(map: Map<Key, Value>, key: Key, what: string): Value {
   const value = map.get(key);

   if (value === undefined) {
      throw runtimeError(`The old database has no ${what} ${String(key)}`);
   }

   return value;
}

const byId = <Row extends { id: number }>(rows: Array<Row>) =>
   new Map(rows.map((row) => [row.id, row]));

type OldContact = OldTables['recipients'][number];

async function saveContact(tx: Tx, contact: OldContact): Promise<string> {
   const { street, postalCode, city, countryCode } = contact;
   const id = newId();
   let addressId: string | null = null;

   if (street && postalCode && city && countryCode) {
      addressId = newId();
      await tx
         .insert(addressesTable)
         .values({ id: addressId, street, postalCode, city, countryCode });
   }

   await tx.insert(contactsTable).values({
      id,
      firstName: contact.firstName,
      lastName: contact.lastName,
      companyName: contact.companyName,
      email: contact.email,
      phoneNumber: contact.phoneNumber,
      addressId,
   });

   return id;
}

async function savePickupPoint(
   tx: Tx,
   delivery: OldTables['deliveries'][number],
): Promise<string | null> {
   // Without a point it was only the recipient's address again.
   if (delivery.pointId === null) {
      return null;
   }

   const { street, postalCode, city, countryCode } = delivery;
   const id = newId();
   const addressId = newId();

   await tx
      .insert(addressesTable)
      .values({ id: addressId, street, postalCode, city, countryCode });
   await tx.insert(pickupPointsTable).values({
      id,
      externalId: delivery.pointId,
      name: delivery.name,
      description: delivery.description,
      addressId,
   });

   return id;
}

/**
 * Copies products, offers with their links, and finished orders. Pending ones
 * aren't copied: the next sync pulls them with everything the old tables lack
 * (parcels, the delivery method, the ids of the order's rows).
 */
export async function convertOldDb(oldDb: Db, tx: Tx, seller: Seller) {
   const old = await readOldTables(oldDb);

   const channelId = newId();
   const createdAt = new Date();
   await tx.insert(channelsTable).values({
      id: channelId,
      type: 'ALLEGRO',
      externalId: seller.login,
      name: seller.name,
      connectedAt: createdAt,
      createdAt,
   });

   const productIds = new Map(old.products.map(({ id }) => [id, newId()]));
   const productIdOf = (id: number) => pick(productIds, id, 'product');

   for (const product of old.products) {
      await tx
         .insert(productsTable)
         .values({ ...product, id: productIdOf(product.id) });
   }

   const deliveryOfferIds = new Set(
      old.offers.flatMap(({ id, externalId }) =>
         externalId === DELIVERY_OFFER ? [id] : [],
      ),
   );
   const offers = old.offers.filter(({ id }) => !deliveryOfferIds.has(id));
   const offerIds = new Map(offers.map(({ id }) => [id, newId()]));
   const offerIdOf = (id: number) => pick(offerIds, id, 'offer');

   for (const offer of offers) {
      await tx.insert(offersTable).values({
         ...offer,
         id: offerIdOf(offer.id),
         channelId,
         imgSrc: imageOf(offer.imgSrc),
      });
   }

   for (const { offerId, productId, quantity } of old.items) {
      if (!deliveryOfferIds.has(offerId)) {
         await tx.insert(itemsTable).values({
            offerId: offerIdOf(offerId),
            productId: productIdOf(productId),
            quantity,
         });
      }
   }

   // The old app didn't save which method an order had.
   const deliveryMethodId = newId();
   const deliveryItem = old.items.find((i) => deliveryOfferIds.has(i.offerId));
   await tx.insert(deliveryMethodsTable).values({
      id: deliveryMethodId,
      channelId,
      externalId: DELIVERY_OFFER,
      name: 'Delivery (old orders)',
      productId: deliveryItem ? productIdOf(deliveryItem.productId) : null,
   });

   const customers = byId(old.customers);
   const recipients = byId(old.recipients);
   const deliveries = byId(old.deliveries);
   const newOrderIds = new Map<number, string>();
   const finished = old.orders.filter(
      ({ status }) => status === 'FULFILLED' || status === 'CANCELLED',
   );

   for (const order of finished) {
      const id = newId();
      const isCancelled = order.status === 'CANCELLED';
      const customer = pick(customers, order.customerId, 'customer');
      const delivery = pick(deliveries, order.deliveryId, 'delivery');
      const finishedAt = order.finishedAt ?? order.sourceUpdatedAt;
      const rows = old.positions.filter((p) => p.orderId === order.id);
      const deliveryRow = rows.find((p) => deliveryOfferIds.has(p.offerId));
      const positions = [
         // The next sync adds a cancelled order's items, with their ids.
         ...(isCancelled ? [] : rows).flatMap((row) =>
            row === deliveryRow
               ? []
               : [
                    {
                       kind: 'PRODUCT' as const,
                       offerId: offerIdOf(row.offerId),
                       title: row.title,
                       imgSrc: imageOf(row.imgSrc),
                       quantity: row.quantity,
                       unitPrice: row.price,
                    },
                 ],
         ),
         {
            kind: 'DELIVERY' as const,
            deliveryMethodId,
            title: deliveryRow?.title ?? 'Delivery',
            quantity: 1,
            unitPrice: deliveryRow?.price ?? 0,
         },
      ].map((position) => ({
         ...position,
         id: newId(),
         orderId: id,
         removedQuantity: 0,
         restoredQuantity: 0,
         chargedQuantity: isCancelled ? null : position.quantity,
      }));

      newOrderIds.set(order.id, id);
      await tx.insert(ordersTable).values({
         id,
         channelId,
         externalId: order.externalId,
         status: isCancelled ? 'CANCELLED' : 'RECORDED',
         requiredDocumentType: order.requiredDocumentType,
         paymentType: order.paymentType,
         buyerId: await saveContact(tx, customer),
         buyerExternalId: customer.externalId,
         total: orderTotalOf(positions),
         buyerNote: order.buyerNote,
         sellerNote: order.sellerNote,
         // Not saved by the old app: the earliest date it had.
         placedAt: new Date(
            Math.min(+order.sourceUpdatedAt, +order.createdAt),
         ),
         sourceUpdatedAt: order.sourceUpdatedAt,
         recordedAt: isCancelled ? null : finishedAt,
         cancelledAt: isCancelled ? finishedAt : null,
         cancelledBy: isCancelled ? 'STAFF' : null,
         createdAt: order.createdAt,
      });
      await tx.insert(positionsTable).values(positions);
      await tx.insert(fulfillmentsTable).values({
         id: newId(),
         orderId: id,
         status: isCancelled ? 'CANCELLED' : 'PENDING',
         recipientId: await saveContact(
            tx,
            pick(recipients, order.recipientId, 'recipient'),
         ),
         deliveryMethodId,
         pickupPointId: await savePickupPoint(tx, delivery),
         packages: order.packages,
         cancelledAt: isCancelled ? finishedAt : null,
      });

      // The next sync brings a cancelled order's payments.
      if (!isCancelled && order.totalPaid > 0) {
         await tx.insert(paymentsTable).values({
            id: newId(),
            orderId: id,
            status: 'PAID',
            amount: order.totalPaid,
         });
      }
   }

   for (const { orderId, ...receipt } of old.receipts) {
      await tx.insert(receiptsTable).values({
         ...receipt,
         id: newId(),
         orderId: pick(newOrderIds, orderId, 'finished order'),
      });
   }

   for (const { orderId, ...invoice } of old.invoices) {
      await tx.insert(invoicesTable).values({
         ...invoice,
         id: newId(),
         orderId: pick(newOrderIds, orderId, 'finished order'),
      });
   }

   const pending = old.orders.filter((order) => !finished.includes(order));

   return {
      copied: {
         products: old.products.length,
         offers: offers.length,
         finishedOrders: finished.length,
         receipts: old.receipts.length,
         invoices: old.invoices.length,
         pendingLeftForSync: pending.length,
      },
      pendingInvoices: pending.flatMap((order) =>
         order.requiredDocumentType === 'INVOICE' ? [order.externalId] : [],
      ),
   };
}
