import { describe, expect, it } from 'vitest';
import { testClient } from 'hono/testing';
import { db, offersTable } from '@wae/db';
import { app } from '../app';

const client = testClient(app);

const seedOffers = (imgSrcs: Array<string>) =>
   db
      .insert(offersTable)
      .values(
         imgSrcs.map((imgSrc, i) => ({
            externalId: `offer-${i}`,
            src: 'allegro',
            title: `Offer ${i}`,
            imgSrc,
         })),
      )
      .returning();

describe('GET /offer/normalize-images', () => {
   it('switches original Allegro images to the 128px version and returns those offers', async () => {
      await seedOffers([
         'https://a.allegroimg.com/original/abc.jpg',
         'https://a.allegroimg.com/s128b/def.jpg',
         'placeholder',
      ]);

      const response = await client.offer['normalize-images'].$get();
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.data.map((offer) => offer.imgSrc)).toEqual([
         'https://a.allegroimg.com/s128b/abc.jpg',
      ]);

      const stored = await db.select().from(offersTable);
      expect(stored.map((offer) => offer.imgSrc)).toEqual([
         'https://a.allegroimg.com/s128b/abc.jpg',
         'https://a.allegroimg.com/s128b/def.jpg',
         'placeholder',
      ]);
   });

   it('changes nothing when every image is already normalized', async () => {
      await seedOffers(['https://a.allegroimg.com/s128b/def.jpg']);

      const response = await client.offer['normalize-images'].$get();

      expect((await response.json()).data).toEqual([]);
   });

   it('returns an empty list when there are no offers', async () => {
      const response = await client.offer['normalize-images'].$get();

      expect(response.status).toBe(200);
      expect((await response.json()).data).toEqual([]);
   });
});
