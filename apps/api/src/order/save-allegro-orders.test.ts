import { describe, expect, it } from 'vitest';
import { fetchCursor, pullProcessingOrdersSince } from '@wae/allegro';
import { db, ordersTable } from '@wae/db';
import { fakeAllegro, rawOrder } from '@wae/allegro/testing';
import { addAllegroUser } from '../test/allegro';
import { saveAllegroOrders } from './save-allegro-orders';

async function pulledOrders() {
   const pulled = await pullProcessingOrdersSince([
      { name: 'alice', cursor: fetchCursor('alice', 'processingOrders') },
   ]);
   return Object.values(pulled).flatMap(({ orders }) => orders);
}

describe('saveAllegroOrders()', () => {
   it('sees orders saved earlier in the same transaction', async () => {
      const alice = addAllegroUser('alice');
      fakeAllegro({
         alice: {
            token: alice.accessToken ?? '',
            offers: ['offer-1'],
            orders: [rawOrder('order-1')],
         },
      });
      const orders = await pulledOrders();

      await db.transaction(async (tx) => {
         await saveAllegroOrders(tx, orders);
         await saveAllegroOrders(tx, orders);
      });

      expect(await db.select().from(ordersTable)).toHaveLength(1);
   });
});
