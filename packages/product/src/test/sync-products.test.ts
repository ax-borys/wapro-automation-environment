import { db, itemsTable, productsTable } from '@wae/db';
import {
   seedChannel,
   seedOffer,
   seedProduct,
   servicesWithoutSchema,
} from '@wae/test';
import * as product from '../index';
import type { SyncProductsInput, SyncProductsOptions } from '../index';

const FIRST_RUN = new Date('2026-12-23T13:00:00Z');
const SECOND_RUN = new Date('2026-12-23T13:15:00Z');

const input = (
   externalId: string,
   overrides: Partial<SyncProductsInput[number]> = {},
): SyncProductsInput[number] => ({
   externalId,
   src: 'wapro',
   name: `Product ${externalId}`,
   imgSrc: null,
   tax: 23,
   stock: 10,
   ...overrides,
});

const syncAt = (
   now: Date,
   products: SyncProductsInput,
   options?: SyncProductsOptions,
) => {
   vi.setSystemTime(now);

   return db.transaction((tx) => product.syncProducts(tx, products, options));
};

/** What each saved product has, by its id in the ERP. */
const saved = async () =>
   Object.fromEntries(
      (await db.select().from(productsTable)).map((row) => [
         row.externalId,
         { stock: row.stock, syncedAt: row.syncedAt },
      ]),
   );

beforeEach(() => {
   vi.useFakeTimers({ toFake: ['Date'], now: FIRST_RUN });
});

afterEach(() => {
   vi.useRealTimers();
});

it('exports an input schema for every service', () => {
   expect(servicesWithoutSchema(product)).toEqual([]);
});

describe('syncProducts()', () => {
   it('moves only the sync time when nothing changed', async () => {
      const products = [input('1'), input('2')];

      expect(await syncAt(FIRST_RUN, products)).toMatchObject([
         { externalId: '1', syncedAt: FIRST_RUN },
         { externalId: '2', syncedAt: FIRST_RUN },
      ]);
      expect(await syncAt(SECOND_RUN, products)).toEqual([]);
      expect(await saved()).toEqual({
         1: { stock: 10, syncedAt: SECOND_RUN },
         2: { stock: 10, syncedAt: SECOND_RUN },
      });
   });

   it('gives old, changed and new products of the source the same time', async () => {
      // Saved before products had a sync time.
      await seedProduct({ externalId: '1', name: 'Product 1', stock: 10 });
      await seedProduct({ externalId: '2', name: 'Product 2', stock: 10 });
      expect(await saved()).toMatchObject({ 1: { syncedAt: null } });

      const returned = await syncAt(FIRST_RUN, [
         input('1', { imgSrc: null }),
         input('2', { stock: 4 }),
         input('3'),
      ]);

      expect(returned.map(({ externalId }) => externalId)).toEqual(['2', '3']);
      expect(await saved()).toEqual({
         1: { stock: 10, syncedAt: FIRST_RUN },
         2: { stock: 4, syncedAt: FIRST_RUN },
         3: { stock: 10, syncedAt: FIRST_RUN },
      });
   });

   it('saves thousands of new products in one run, each once', async () => {
      const externalIds = Array.from({ length: 5000 }, (_, i) => String(i));
      const returned = await syncAt(
         FIRST_RUN,
         externalIds.map((externalId) => input(externalId)),
      );
      const rows = await db.select().from(productsTable);

      for (const products of [returned, rows]) {
         expect(products).toHaveLength(5000);
         expect(new Set(products.map((p) => p.externalId))).toEqual(
            new Set(externalIds),
         );
         expect(new Set(products.map((p) => p.syncedAt?.getTime()))).toEqual(
            new Set([FIRST_RUN.getTime()]),
         );
      }

      expect(new Set(returned.map(({ id }) => id))).toEqual(
         new Set(rows.map(({ id }) => id)),
      );
   });

   it('leaves the products of another source alone', async () => {
      await syncAt(FIRST_RUN, [
         input('1'),
         input('2'),
         input('other', { src: 'other-erp' }),
      ]);

      const returned = await syncAt(
         SECOND_RUN,
         // The other source changed too, but isn't synced now.
         [
            input('1', { stock: 7 }),
            input('2'),
            input('other', { src: 'other-erp', stock: 1 }),
         ],
         { scope: ['wapro'] },
      );

      expect(returned).toMatchObject([
         { externalId: '1', stock: 7, syncedAt: SECOND_RUN },
      ]);
      expect(returned).toHaveLength(1);
      expect(await saved()).toEqual({
         1: { stock: 7, syncedAt: SECOND_RUN },
         2: { stock: 10, syncedAt: SECOND_RUN },
         other: { stock: 10, syncedAt: FIRST_RUN },
      });
   });

   it('still removes products the ERP no longer has, with their links', async () => {
      await syncAt(FIRST_RUN, [input('1'), input('2')]);

      const [kept, gone] = await db
         .select()
         .from(productsTable)
         .orderBy(productsTable.externalId);
      const offer = await seedOffer((await seedChannel()).id);

      await db.insert(itemsTable).values([
         { offerId: offer.id, productId: kept.id, quantity: 1 },
         { offerId: offer.id, productId: gone.id, quantity: 1 },
      ]);

      expect(await syncAt(SECOND_RUN, [input('1')])).toEqual([]);
      expect(Object.keys(await saved())).toEqual(['1']);
      expect(await db.select().from(itemsTable)).toEqual([
         { offerId: offer.id, productId: kept.id, quantity: 1 },
      ]);
   });
});
