import { db, positionsTable } from '@wae/db';
import { seedOffer, seedOrder, seedOrderRefs } from '@wae/test';
import { saveReceipts } from '../services/save-receipts';

/** Orders and offers with the given ids, and one position for each pair. */
async function seedPositions(pairs: Array<[orderId: number, offerId: number]>) {
   const refs = await seedOrderRefs();

   for (const id of new Set(pairs.map(([orderId]) => orderId))) {
      await seedOrder(refs, { id, externalId: `order-${id}` });
   }
   for (const id of new Set(pairs.map(([, offerId]) => offerId))) {
      await seedOffer({ id, externalId: `offer-${id}` });
   }

   await db.insert(positionsTable).values(
      pairs.map(([orderId, offerId]) => ({
         orderId,
         offerId,
         title: `Offer ${offerId}`,
         imgSrc: '',
         quantity: 1,
         price: 100,
      })),
   );
}

describe('saveReceipts()', () => {
   it('links each position to its own receipt when the ids would collide as text', async () => {
      // Glued without a separator, (order 1, offer 23) and (order 12, offer 3) are both "123".
      await seedPositions([
         [1, 23],
         [12, 3],
      ]);

      const receipts = await db.transaction((tx) =>
         saveReceipts(tx, [
            {
               orderId: 1,
               number: 'R1',
               fiscalNumber: 'F1',
               positions: [{ offerId: 23 }],
            },
            {
               orderId: 12,
               number: 'R12',
               fiscalNumber: 'F12',
               positions: [{ offerId: 3 }],
            },
         ]),
      );
      const receiptOf = new Map(receipts.map((r) => [r.orderId, r.id]));

      const positions = await db.select().from(positionsTable);
      expect(
         positions.map((p) => ({
            orderId: p.orderId,
            offerId: p.offerId,
            receiptId: p.receiptId,
         })),
      ).toEqual(
         expect.arrayContaining([
            { orderId: 1, offerId: 23, receiptId: receiptOf.get(1) },
            { orderId: 12, offerId: 3, receiptId: receiptOf.get(12) },
         ]),
      );
   });
});
