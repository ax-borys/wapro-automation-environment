import { db, itemsTable, productsTable } from '@wae/db';
import { getAllOffersWithItems } from '../../services/get-all-offers-with-items';
import { generateTestOffer, seedOffer } from '../helpers';

describe('getAllOffersWithItems()', () => {
   it("gives each product its own item's quantity", async () => {
      const offer = await seedOffer(generateTestOffer());
      const [cable, charger] = await db
         .insert(productsTable)
         .values([
            { externalId: 'cable', src: 'wapro', name: 'Cable', tax: 23 },
            { externalId: 'charger', src: 'wapro', name: 'Charger', tax: 23 },
         ])
         .returning();

      await db.insert(itemsTable).values([
         { offerId: offer.id, productId: cable.id, quantity: 2 },
         { offerId: offer.id, productId: charger.id, quantity: 5 },
      ]);

      const [result] = await getAllOffersWithItems();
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
      const offer = await seedOffer(generateTestOffer());

      expect(await getAllOffersWithItems()).toEqual([{ ...offer, items: [] }]);
   });
});
