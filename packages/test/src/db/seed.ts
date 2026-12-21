import {
   addressesTable,
   channelsTable,
   contactsTable,
   db,
   offersTable,
   ordersTable,
} from '@wae/db';

type ChannelInsert = typeof channelsTable.$inferInsert;
type ContactInsert = typeof contactsTable.$inferInsert;
type OfferInsert = typeof offersTable.$inferInsert;
type OrderInsert = typeof ordersTable.$inferInsert;

export async function seedChannel(overrides: Partial<ChannelInsert> = {}) {
   const [channel] = await db
      .insert(channelsTable)
      .values({
         type: 'ALLEGRO',
         externalId: 'account-1',
         name: 'Allegro',
         ...overrides,
      })
      .returning();

   return channel;
}

/** A contact with its own address. */
export async function seedContact(overrides: Partial<ContactInsert> = {}) {
   const [address] = await db
      .insert(addressesTable)
      .values({
         postalCode: '00-001',
         street: 'Testowa 1',
         countryCode: 'PL',
         city: 'Warszawa',
      })
      .returning();
   const [contact] = await db
      .insert(contactsTable)
      .values({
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
) {
   const buyerId = overrides.buyerId ?? (await seedContact()).id;
   const [order] = await db
      .insert(ordersTable)
      .values({
         channelId,
         externalId: 'order-1',
         requiredDocumentType: 'RECEIPT',
         paymentType: 'PREPAID',
         total: 100,
         deliveryCost: 0,
         placedAt: new Date(),
         sourceUpdatedAt: new Date(),
         sourceFingerprint: '',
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
   channelId,
   externalId: 'external-1',
   title: 'Title for test product #1',
   imgSrc: 'https://placeholder.com/128x128',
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
