import type { FakeAccount } from '@wae/allegro/testing';
import { db } from '@wae/db';
import { recordingCopyOf } from '@wae/kernel';
import { getOrders } from '@wae/order';
import { testClient } from 'hono/testing';
import { app } from '../app';
import { addAllegroUser } from './allegro';

const client = testClient(app);
const { order } = client;

/** A connected account whose orders the test can change. */
export function connect(
   name: string,
   orders: FakeAccount['orders'],
   overrides: Parameters<typeof addAllegroUser>[1] = {},
): FakeAccount {
   return {
      token: addAllegroUser(name, overrides).accessToken ?? '',
      offers: ['offer-1', 'offer-2'],
      orders,
      shipments: {},
   };
}

export const sync = async () =>
   (await (await order.sync.$post()).json()).data;

/** Links every offer to a product, so orders can be recorded. */
export async function linkOffers(productName?: string) {
   const products = (await (await client.product.$get()).json()).data ?? [];
   const offers = (await (await client.offer.$get()).json()).data ?? [];
   const product =
      products.find(({ name }) => name === productName) ?? products[0];

   for (const { id: offerId } of offers) {
      await client.offer.items.$put({
         json: { offerId, items: [{ productId: product.id, quantity: 1 }] },
      });
   }
}

/** What the web app sends along when it records the order. */
export const seen = (orderId: string) =>
   db.transaction(async (tx) =>
      (await getOrders(tx, [orderId])).map((shown) => recordingCopyOf(shown)),
   );

export const record = async (orderId: string, fiscalNumber = 'W000001') =>
   order.record.$post({
      json: {
         orders: await seen(orderId),
         receipts: [{ orderId, fiscalNumber }],
      },
   });
