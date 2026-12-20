import { db, ordersTable } from '@wae/db';
import { seedOrder, seedOrderRefs } from '@wae/test';
import { eq } from 'drizzle-orm';
import * as v from 'valibot';
import { syncOrders, syncOrdersInputSchema } from '../application/sync-orders';

const incoming = (
   overrides: Partial<Parameters<typeof syncOrders>[1][number]> = {},
) => ({
   src: 'allegro',
   externalId: 'order-1',
   buyerNote: null,
   sellerNote: null,
   ...overrides,
});

const sync = (input: Parameters<typeof syncOrders>[1]) =>
   db.transaction((tx) => syncOrders(tx, input));

const storedById = async (id: number) => {
   const [order] = await db
      .select()
      .from(ordersTable)
      .where(eq(ordersTable.id, id));

   return order;
};

describe('syncOrders()', () => {
   it('does nothing when no orders are given', async () => {
      const order = await seedOrder(await seedOrderRefs());

      await expect(sync([])).resolves.toEqual([]);
      expect(await storedById(order.id)).toEqual(order);
   });

   it('updates the notes and leaves every other field as it was', async () => {
      const order = await seedOrder(await seedOrderRefs(), {
         status: 'FULFILLED',
         requiredDocumentType: 'INVOICE',
      });

      const updated = await sync([
         incoming({ buyerNote: 'Please hurry', sellerNote: 'Fragile' }),
      ]);

      const expected = {
         ...order,
         buyerNote: 'Please hurry',
         sellerNote: 'Fragile',
      };
      expect(updated).toEqual([expected]);
      expect(await storedById(order.id)).toEqual(expected);
   });

   it('clears a note that was removed at the source', async () => {
      const order = await seedOrder(await seedOrderRefs(), {
         buyerNote: 'Please hurry',
         sellerNote: 'Fragile',
      });

      await sync([incoming({ buyerNote: 'Please hurry' })]);

      expect(await storedById(order.id)).toMatchObject({
         buyerNote: 'Please hurry',
         sellerNote: null,
      });
   });

   it('writes nothing when it is repeated with the same values', async () => {
      const order = await seedOrder(await seedOrderRefs());
      const input = [incoming({ sellerNote: 'Fragile' })];

      expect(await sync(input)).toHaveLength(1);
      expect(await sync(input)).toEqual([]);
      expect((await storedById(order.id)).sellerNote).toBe('Fragile');
   });

   it('uses the last one when an order is given twice', async () => {
      const order = await seedOrder(await seedOrderRefs());

      const updated = await sync([
         incoming({ sellerNote: 'old' }),
         incoming({ sellerNote: 'new' }),
      ]);

      expect(updated).toHaveLength(1);
      expect((await storedById(order.id)).sellerNote).toBe('new');
   });

   it('skips orders that are not stored', async () => {
      const order = await seedOrder(await seedOrderRefs());

      const updated = await sync([
         incoming({ externalId: 'unknown', sellerNote: 'other' }),
         incoming({ sellerNote: 'Fragile' }),
      ]);

      expect(updated.map(({ id }) => id)).toEqual([order.id]);
      expect(await db.select().from(ordersTable)).toHaveLength(1);
   });

   it('does not touch an order with the same external id from another source', async () => {
      const refs = await seedOrderRefs();
      const allegro = await seedOrder(refs, { src: 'allegro' });
      const shop = await seedOrder(refs, { src: 'shop' });

      await sync([incoming({ src: 'allegro', sellerNote: 'Fragile' })]);

      expect((await storedById(allegro.id)).sellerNote).toBe('Fragile');
      expect((await storedById(shop.id)).sellerNote).toBeNull();
   });

   it('never writes fields that are not synchronized, even when they are passed', async () => {
      const order = await seedOrder(await seedOrderRefs());
      const withStatus = {
         ...incoming({ sellerNote: 'Fragile' }),
         status: 'CANCELLED',
         totalToPay: 1,
      };

      await sync([withStatus]);

      expect(await storedById(order.id)).toEqual({
         ...order,
         sellerNote: 'Fragile',
      });
   });
});

describe('syncOrdersInputSchema', () => {
   it('keeps only the order reference and the synchronized fields', () => {
      expect(
         v.parse(syncOrdersInputSchema, [
            { ...incoming({ sellerNote: 'Fragile' }), status: 'CANCELLED' },
         ]),
      ).toEqual([incoming({ sellerNote: 'Fragile' })]);
   });

   it('rejects an order without its notes, so they cannot be cleared by accident', () => {
      expect(
         v.safeParse(syncOrdersInputSchema, [
            { src: 'allegro', externalId: 'order-1' },
         ]).success,
      ).toBe(false);
   });
});
