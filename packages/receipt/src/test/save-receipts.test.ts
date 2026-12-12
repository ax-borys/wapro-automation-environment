import {
   addressesTable,
   customersTable,
   db,
   deliveriesTable,
   offersTable,
   ordersTable,
   positionsTable,
   recipientsTable,
} from '@wae/db';
import { saveReceipts } from '../services/save-receipts';

/** Orders and offers with the given ids, each order with one position per offer. */
async function seedPositions(pairs: Array<[orderId: number, offerId: number]>) {
   const [address] = await db
      .insert(addressesTable)
      .values({
         postalCode: '00-001',
         street: 'Street 1',
         countryCode: 'PL',
         city: 'City',
      })
      .returning();
   const [customer] = await db.insert(customersTable).values({}).returning();
   const [recipient] = await db
      .insert(recipientsTable)
      .values({ addressId: address.id })
      .returning();
   const [delivery] = await db
      .insert(deliveriesTable)
      .values({ addressId: address.id })
      .returning();

   await db.insert(ordersTable).values(
      [...new Set(pairs.map(([orderId]) => orderId))].map((id) => ({
         id,
         customerId: customer.id,
         recepientId: recipient.id,
         deliveryId: delivery.id,
         externalId: `order-${id}`,
         src: 'allegro',
         status: 'PROCESSING' as const,
         totalToPay: 100,
         totalPaid: 100,
         paymentMethod: 'PREPAID' as const,
         preparedAt: new Date(),
      })),
   );
   await db.insert(offersTable).values(
      [...new Set(pairs.map(([, offerId]) => offerId))].map((id) => ({
         id,
         externalId: `offer-${id}`,
         src: 'allegro',
         title: `Offer ${id}`,
         imgSrc: '',
      })),
   );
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
