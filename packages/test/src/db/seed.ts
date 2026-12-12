import {
   addressesTable,
   customersTable,
   db,
   deliveriesTable,
   offersTable,
   ordersTable,
   recipientsTable,
} from '@wae/db';

type OfferInsert = typeof offersTable.$inferInsert;
type OrderInsert = typeof ordersTable.$inferInsert;

/** The rows an order must point to. */
export type OrderRefs = Pick<
   OrderInsert,
   'customerId' | 'recepientId' | 'deliveryId'
>;

/** An address, customer, recipient and delivery for orders to point to. */
export async function seedOrderRefs(): Promise<OrderRefs> {
   const [address] = await db
      .insert(addressesTable)
      .values({
         postalCode: '00-001',
         street: 'Testowa 1',
         countryCode: 'PL',
         city: 'Warszawa',
      })
      .returning();
   const [customer] = await db.insert(customersTable).values({}).returning();
   const [recipient] = await db
      .insert(recipientsTable)
      .values({ addressId: address.id })
      .returning();
   const [delivery] = await db
      .insert(deliveriesTable)
      .values({ addressId: address.id })
      .returning();

   return {
      customerId: customer.id,
      recepientId: recipient.id,
      deliveryId: delivery.id,
   };
}

/** An order as stored, with test defaults. */
export async function seedOrder(
   refs: OrderRefs,
   overrides: Partial<OrderInsert> = {},
) {
   const [order] = await db
      .insert(ordersTable)
      .values({
         ...refs,
         externalId: 'order-1',
         src: 'allegro',
         status: 'PROCESSING',
         totalToPay: 100,
         totalPaid: 100,
         paymentMethod: 'PREPAID',
         preparedAt: new Date(),
         ...overrides,
      })
      .returning();

   return order;
}

/** Offer values with test defaults, ready to insert or to pass to a service. */
export const offerInput = (overrides: Partial<OfferInsert> = {}) => ({
   externalId: 'external-1',
   src: 'test',
   title: 'Title for test product #1',
   imgSrc: 'https://placeholder.com/128x128',
   ...overrides,
});

/** An offer as stored, with test defaults. */
export async function seedOffer(overrides: Partial<OfferInsert> = {}) {
   const [offer] = await db
      .insert(offersTable)
      .values(offerInput(overrides))
      .returning();

   return offer;
}
