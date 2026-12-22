import { db, itemsTable, offersTable, productsTable } from '@wae/db';
import { newId } from '@wae/lib';
import { offerInput, seedChannel, seedOffer } from '@wae/test';
import {
   addItems,
   addProducts,
   createOffer,
   updateAndUnlinkItems,
} from '../../index';

const cable = (overrides: { id?: string; name?: string } = {}) => ({
   id: newId(),
   externalId: 'cable',
   src: 'wapro',
   name: 'Cable',
   tax: 23 as const,
   stock: 1,
   ...overrides,
});
const add = (...products: Array<ReturnType<typeof cable>>) =>
   db.transaction((tx) => addProducts(tx, products));

const create = (input: ReturnType<typeof offerInput>) =>
   db.transaction((tx) => createOffer(tx, input));

/** An offer and a product to link to it. */
const seedLink = async () => {
   const offer = await seedOffer((await seedChannel()).id);
   const [product] = await add(cable());

   return { offerId: offer.id, productId: product.id, quantity: 2 };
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

describe('addProducts()', () => {
   it('gives the saved product, also for a new id', async () => {
      const [product] = await add(cable());

      expect(await add(cable(), cable())).toEqual([product]);
      expect(await db.select().from(productsTable)).toEqual([product]);
   });

   it('refuses the same product with different data', async () => {
      await add(cable());

      await expect(add(cable({ name: 'Other' }))).rejects.toMatchObject({
         code: 'CONFLICT',
      });
   });
});

describe('items', () => {
   it('adds a link once, and refuses another quantity', async () => {
      const item = await seedLink();
      const link = (quantity: number) =>
         db.transaction((tx) => addItems(tx, [{ ...item, quantity }]));

      expect(await link(2)).toEqual([item]);
      expect(await link(2)).toEqual([item]);
      await expect(link(3)).rejects.toMatchObject({ code: 'CONFLICT' });
   });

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
