import { db, itemsTable, productsTable } from '@wae/db';
import { newId } from '@wae/lib';
import { getAllOffersWithItems } from '../../services/get-all-offers-with-items';
import { seedChannel, seedOffer } from '@wae/test';

const wapro = (externalId: string) => ({
   id: newId(),
   externalId,
   src: 'wapro',
   tax: 23 as const,
});

describe('getAllOffersWithItems()', () => {
   it("gives each product its own item's quantity", async () => {
      const offer = await seedOffer((await seedChannel()).id);
      const [cable, charger] = await db
         .insert(productsTable)
         .values([
            { ...wapro('cable'), name: 'Cable' },
            { ...wapro('charger'), name: 'Charger' },
         ])
         .returning();

      await db.insert(itemsTable).values([
         { offerId: offer.id, productId: cable.id, quantity: 2 },
         { offerId: offer.id, productId: charger.id, quantity: 5 },
      ]);

      const [result] = await db.transaction((tx) => getAllOffersWithItems(tx));
      const quantities = Object.fromEntries(
         result.items.map((i) => [i.externalId, i.quantity]),
      );

      expect(quantities).toEqual({ cable: 2, charger: 5 });
      expect(result).toEqual({
         ...offer,
         items: expect.arrayContaining([
            { ...cable, quantity: 2 },
            { ...charger, quantity: 5 },
         ]),
      });
   });

   it('gives an offer without linked products no items', async () => {
      const offer = await seedOffer((await seedChannel()).id);

      expect(
         await db.transaction((tx) => getAllOffersWithItems(tx)),
      ).toEqual([{ ...offer, items: [] }]);
   });
});
