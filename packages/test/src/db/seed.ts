import {
   addressesTable,
   channelsTable,
   contactsTable,
   db,
   offersTable,
   ordersTable,
   productsTable,
} from '@wae/db';
import type { Db } from '@wae/db';
import { newId } from '@wae/lib';

type ChannelInsert = typeof channelsTable.$inferInsert;
type ContactInsert = typeof contactsTable.$inferInsert;
type OfferInsert = typeof offersTable.$inferInsert;
type OrderInsert = typeof ordersTable.$inferInsert;
type ProductInsert = typeof productsTable.$inferInsert;

/** The database, or a transaction: one saves many rows much faster. */
export type SeedTarget = Pick<Db, 'insert'>;

export async function seedChannel(overrides: Partial<ChannelInsert> = {}) {
   const [channel] = await db
      .insert(channelsTable)
      .values({
         id: newId(),
         type: 'ALLEGRO',
         externalId: 'account-1',
         name: 'Allegro',
         ...overrides,
      })
      .returning();

   return channel;
}

/** A contact with its own address. */
export async function seedContact(
   overrides: Partial<ContactInsert> = {},
   target: SeedTarget = db,
) {
   const [address] = await target
      .insert(addressesTable)
      .values({
         id: newId(),
         postalCode: '00-001',
         street: 'Testowa 1',
         countryCode: 'PL',
         city: 'Warszawa',
      })
      .returning();
   const [contact] = await target
      .insert(contactsTable)
      .values({
         id: newId(),
         firstName: 'Jan',
         lastName: 'Kowalski',
         addressId: address.id,
         ...overrides,
      })
      .returning();

   return contact;
}

/** A pending order of the given channel, with its own buyer. */
export async function seedOrder(
   channelId: string,
   overrides: Partial<OrderInsert> = {},
   target: SeedTarget = db,
) {
   const buyerId = overrides.buyerId ?? (await seedContact({}, target)).id;
   const [order] = await target
      .insert(ordersTable)
      .values({
         id: newId(),
         channelId,
         externalId: 'order-1',
         requiredDocumentType: 'RECEIPT',
         paymentType: 'PREPAID',
         total: 100,
         placedAt: new Date(),
         sourceUpdatedAt: new Date(),
         ...overrides,
         buyerId,
      })
      .returning();

   return order;
}

/** Offer values with test defaults, ready to insert or to pass to a service. */
export const offerInput = (
   channelId: string,
   overrides: Partial<OfferInsert> = {},
) => ({
   id: newId(),
   channelId,
   externalId: 'external-1',
   title: 'Title for test product #1',
   imgSrc: 'https://placehold.co/128x128.png',
   ...overrides,
});

export async function seedOffer(
   channelId: string,
   overrides: Partial<OfferInsert> = {},
) {
   const [offer] = await db
      .insert(offersTable)
      .values(offerInput(channelId, overrides))
      .returning();

   return offer;
}

/** A WAPRO product. */
export async function seedProduct(overrides: Partial<ProductInsert> = {}) {
   const [product] = await db
      .insert(productsTable)
      .values({
         id: newId(),
         externalId: '1',
         src: 'wapro',
         name: 'Product #1',
         tax: 23,
         ...overrides,
      })
      .returning();

   return product;
}
