import { db, itemsTable, offersTable } from '@wae/db';
import { newId } from '@wae/lib';
import { offerInput, seedChannel, seedOffer, seedProduct } from '@wae/test';
import { createOffer, updateAndUnlinkItems } from '../../index';

const create = (input: ReturnType<typeof offerInput>) =>
   db.transaction((tx) => createOffer(tx, input));

/** An offer and a product to link to it. */
const seedLink = async () => {
   const offer = await seedOffer((await seedChannel()).id);
   const product = await seedProduct();

   return { offerId: offer.id, productId: product.id };
};

describe('createOffer()', () => {
   it('gives the saved offer, also for a new id', async () => {
      const input = offerInput((await seedChannel()).id);
      const offer = await create(input);

      expect(await create(input)).toEqual(offer);
      expect(await create({ ...input, id: newId() })).toEqual(offer);
      expect(await db.select().from(offersTable)).toEqual([offer]);
   });

   it('refuses the same offer with different data', async () => {
      const input = offerInput((await seedChannel()).id);
      await create(input);

      await expect(create({ ...input, title: 'Other' })).rejects.toMatchObject({
         code: 'CONFLICT',
      });
   });
});

describe('items', () => {
   it('links a product given twice once, with the last quantity', async () => {
      const { offerId, productId } = await seedLink();
      const update = () =>
         db.transaction((tx) =>
            updateAndUnlinkItems(tx, {
               offerId,
               items: [
                  { productId, quantity: 1 },
                  { productId, quantity: 4 },
               ],
            }),
         );
      await update();
      await update();

      expect(await db.select().from(itemsTable)).toEqual([
         { offerId, productId, quantity: 4 },
      ]);
   });

   it('refuses an offer that does not exist', async () => {
      await expect(
         db.transaction((tx) =>
            updateAndUnlinkItems(tx, { offerId: newId(), items: [] }),
         ),
      ).rejects.toMatchObject({ code: 'INVALID_REFERENCE' });
   });
});
