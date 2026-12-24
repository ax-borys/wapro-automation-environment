import { fakeAllegro, rawOrder } from '@wae/allegro/testing';
import { db, itemsTable, productsTable } from '@wae/db';
import { getProducts, WaproError } from '@wae/wapro';
import { testClient } from 'hono/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../app';
import { parseErrorBody } from '../test/error-body';
import { connect, linkOffers, sync } from '../test/orders';

vi.mock('@wae/wapro', { spy: true });

const client = testClient(app);

const savedRows = async () => ({
   products: await db.select().from(productsTable),
   links: await db.select().from(itemsTable),
});

/** Products from an earlier copy, two offers linked to one of them. */
async function linkedProducts() {
   fakeAllegro({
      alice: connect('alice', [
         rawOrder('order-1', { offerIds: ['offer-1', 'offer-2'] }),
      ]),
   });
   await sync();
   await linkOffers();

   const rows = await savedRows();

   expect(rows.products).not.toEqual([]);
   expect(rows.links).toHaveLength(2);

   return rows;
}

beforeEach(() => {
   vi.mocked(getProducts).mockClear();
});

describe('GET /product', () => {
   it('refuses an empty answer of WAPRO, and changes nothing', async () => {
      const before = await linkedProducts();

      vi.mocked(getProducts).mockResolvedValueOnce([]);

      const response = await client.product.$get();

      expect(response.status).toBe(502);
      expect(parseErrorBody(await response.json()).error).toMatchObject({
         code: 'UNAVAILABLE',
         provider: 'wapro',
      });
      expect(await savedRows()).toEqual(before);
   });

   it('asks WAPRO once for two requests at the same time', async () => {
      const responses = await Promise.all([
         client.product.$get(),
         client.product.$get(),
      ]);
      const [first, second] = await Promise.all(
         responses.map(async (response) => (await response.json()).data),
      );

      expect(responses.map(({ status }) => status)).toEqual([200, 200]);
      expect(getProducts).toHaveBeenCalledTimes(1);
      expect(first).toHaveLength((await getProducts()).length);
      expect(second).toEqual(first);
   });

   it('works again once WAPRO is back', async () => {
      const before = await linkedProducts();

      vi.mocked(getProducts).mockRejectedValueOnce(
         new WaproError('UNAVAILABLE', "WAPRO isn't answering."),
      );

      const failed = await client.product.$get();

      expect(failed.status).toBe(502);
      expect(await savedRows()).toEqual(before);

      const response = await client.product.$get();
      const { data } = await response.json();

      expect(response.status).toBe(200);
      expect(data?.map(({ id }) => id).sort()).toEqual(
         before.products.map(({ id }) => id).sort(),
      );
      expect(data?.[0].syncedAt).toEqual(expect.any(String));
   });
});
