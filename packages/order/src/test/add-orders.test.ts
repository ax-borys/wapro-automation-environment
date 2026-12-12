import {
   addressesTable,
   customersTable,
   db,
   deliveriesTable,
   offersTable,
   ordersTable,
   positionsTable,
   recipientsTable,
} from '@wae/db';
import { addOrders } from '../services/add-orders';

async function seed() {
   const [address] = await db
      .insert(addressesTable)
      .values({
         postalCode: '00-001',
         street: 'Street 1',
         countryCode: 'PL',
         city: 'City',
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
   await db.insert(offersTable).values({
      externalId: 'offer-1',
      src: 'allegro',
      title: 'Offer',
      imgSrc: '',
   });

   return {
      customerId: customer.id,
      recepientId: recipient.id,
      deliveryId: delivery.id,
   };
}

function orderInput(
   refs: Awaited<ReturnType<typeof seed>>,
   externalId: string,
   src = 'allegro',
   offerSrc = 'allegro',
) {
   return {
      ...refs,
      externalId,
      src,
      status: 'PROCESSING' as const,
      totalToPay: 100,
      totalPaid: 100,
      paymentMethod: 'PREPAID' as const,
      packages: 1,
      positions: [
         {
            title: 'Offer',
            imgSrc: '',
            quantity: 1,
            price: 100,
            offer: { externalId: 'offer-1', src: offerSrc },
         },
      ],
   };
}

const add = (input: Parameters<typeof addOrders>[1]) =>
   db.transaction((tx) => addOrders(tx, input));

describe('addOrders()', () => {
   it('adds nothing and does not fail when every order exists', async () => {
      const refs = await seed();
      await add([orderInput(refs, 'order-1')]);

      expect(await add([orderInput(refs, 'order-1')])).toEqual([]);
      expect(await db.select().from(ordersTable)).toHaveLength(1);
      expect(await db.select().from(positionsTable)).toHaveLength(1);
   });

   it('adds only the new orders, with their positions', async () => {
      const refs = await seed();
      await add([orderInput(refs, 'order-1')]);

      const added = await add([
         orderInput(refs, 'order-1'),
         orderInput(refs, 'order-2'),
      ]);

      expect(added.map((order) => order.externalId)).toEqual(['order-2']);
      expect(added[0].positions).toHaveLength(1);
      expect(await db.select().from(ordersTable)).toHaveLength(2);
      expect(await db.select().from(positionsTable)).toHaveLength(2);
   });

   it('treats the same external id from another source as a new order', async () => {
      const refs = await seed();
      await add([orderInput(refs, 'order-1', 'allegro')]);

      const added = await add([orderInput(refs, 'order-1', 'shop')]);

      expect(added.map((order) => [order.src, order.externalId])).toEqual([
         ['shop', 'order-1'],
      ]);
   });

   it("links a position to the offer from the position's source", async () => {
      const refs = await seed();
      const [shopOffer] = await db
         .insert(offersTable)
         .values({
            externalId: 'offer-1',
            src: 'shop',
            title: 'Shop offer',
            imgSrc: '',
         })
         .returning();

      const [added] = await add([
         orderInput(refs, 'order-1', 'allegro', 'shop'),
      ]);

      expect(added.positions.map((p) => p.offerId)).toEqual([shopOffer.id]);
   });

   it("fails when only another source's offer has that external id", async () => {
      const refs = await seed();

      await expect(
         add([orderInput(refs, 'order-1', 'allegro', 'shop')]),
      ).rejects.toThrow('Offers are not synchronized: shop/offer-1.');
      expect(await db.select().from(ordersTable)).toHaveLength(0);
   });
});
