import type { ChannelOffer } from '@wae/contract';
import { db, itemsTable, offersTable, productsTable } from '@wae/db';
import { newId } from '@wae/lib';
import { seedChannel, seedOffer } from '@wae/test';
import { eq } from 'drizzle-orm';
import { syncOffers } from '../../services/sync-offers';

const mug = { externalId: 'mug', title: 'Mug', imgSrc: 'mug.jpg' };

const sync = (channelId: string, offers: Array<ChannelOffer>) =>
   db.transaction((tx) => syncOffers(tx, { channelId, offers }));

/** A stored offer made of one product. */
async function seedLinkedOffer(channelId: string) {
   const offer = await seedOffer(channelId, mug);
   const [product] = await db
      .insert(productsTable)
      .values({
         id: newId(),
         externalId: 'p-1',
         src: 'wapro',
         name: 'Mug',
         tax: 23,
      })
      .returning();
   await db
      .insert(itemsTable)
      .values({ offerId: offer.id, productId: product.id, quantity: 1 });

   return offer;
}

describe('syncOffers()', () => {
   it('creates an unknown offer', async () => {
      const { id: channelId } = await seedChannel();

      const [offer] = await sync(channelId, [mug]);

      expect(await db.select().from(offersTable)).toEqual([offer]);
      expect(offer).toMatchObject({ ...mug, channelId });
   });

   it('changes nothing when repeated', async () => {
      const { id: channelId } = await seedChannel();
      await sync(channelId, [mug]);

      expect(await sync(channelId, [mug])).toEqual([]);
      expect(await db.select().from(offersTable)).toHaveLength(1);
   });

   it('takes the last of two copies of an offer', async () => {
      const { id: channelId } = await seedChannel();
      await sync(channelId, [mug, { ...mug, title: 'Big mug' }]);

      expect(await db.select().from(offersTable)).toMatchObject([
         { title: 'Big mug' },
      ]);
   });

   it('updates a changed offer and unlinks its products', async () => {
      const { id: channelId } = await seedChannel();
      const { id } = await seedLinkedOffer(channelId);

      const changed = await sync(channelId, [{ ...mug, title: 'Big mug' }]);

      expect(changed).toMatchObject([{ id, title: 'Big mug' }]);
      expect(await db.select().from(itemsTable)).toHaveLength(0);
   });

   it('keeps the image and products when the channel gives no image', async () => {
      const { id: channelId } = await seedChannel();
      await seedLinkedOffer(channelId);

      expect(await sync(channelId, [{ ...mug, imgSrc: null }])).toEqual([]);
      expect(await db.select().from(offersTable)).toMatchObject([mug]);
      expect(await db.select().from(itemsTable)).toHaveLength(1);
   });

   it('keeps the products when the first image arrives', async () => {
      const { id: channelId } = await seedChannel();
      await seedLinkedOffer(channelId);
      await db.update(offersTable).set({ imgSrc: null });

      expect(await sync(channelId, [mug])).toMatchObject([mug]);
      expect(await db.select().from(itemsTable)).toHaveLength(1);
   });

   it('leaves an unchanged offer and its products alone', async () => {
      const { id: channelId } = await seedChannel();
      await seedLinkedOffer(channelId);

      expect(await sync(channelId, [mug])).toEqual([]);
      expect(await db.select().from(itemsTable)).toHaveLength(1);
   });

   it("does not touch another channel's offer with the same external id", async () => {
      const { id: channelId } = await seedChannel();
      const other = await seedChannel({ externalId: 'account-2' });
      const otherOffer = await seedOffer(other.id, mug);

      await sync(channelId, [{ ...mug, title: 'Big mug' }]);

      expect(
         await db
            .select()
            .from(offersTable)
            .where(eq(offersTable.channelId, other.id)),
      ).toEqual([otherOffer]);
   });
});
