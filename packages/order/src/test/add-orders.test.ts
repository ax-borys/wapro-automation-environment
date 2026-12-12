import { db, ordersTable, positionsTable } from '@wae/db';
import { seedOffer, seedOrderRefs } from '@wae/test';
import { addOrders } from '../services/add-orders';

async function seed() {
   const refs = await seedOrderRefs();
   await seedOffer({ externalId: 'offer-1', src: 'allegro', title: 'Offer' });
   return refs;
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
      const shopOffer = await seedOffer({ externalId: 'offer-1', src: 'shop' });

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
