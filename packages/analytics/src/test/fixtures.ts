import type { Analytics, Order } from '@wae/contract';
import {
   db,
   deliveryMethodsTable,
   fulfillmentsTable,
   itemsTable,
   ordersTable,
   positionsTable,
   refundsTable,
} from '@wae/db';
import { isRecorded } from '@wae/kernel';
import { newId } from '@wae/lib';
import { seedChannel, seedOffer, seedOrder, seedProduct } from '@wae/test';
import type { SeedTarget } from '@wae/test';
import { eq } from 'drizzle-orm';
import { getAnalytics } from '../index';

/** Wednesday, 14:20 in Poland. */
export const AT = new Date('2026-12-23T13:20:00Z');

export const analyticsAt = (at: Date = AT): Promise<Analytics> =>
   db.transaction((tx) => getAnalytics(tx, { at }));

const MINUTE_MS = 60 * 1000;

export const minutesBefore = (date: Date, minutes: number) =>
   new Date(date.getTime() - minutes * MINUTE_MS);

export type Shop = { channelId: string; deliveryMethodId: string };

/** A channel with one delivery method. */
export async function openShop(methodName = 'Courier'): Promise<Shop> {
   const { id: channelId } = await seedChannel({ externalId: newId() });
   const deliveryMethodId = newId();

   await db.insert(deliveryMethodsTable).values({
      id: deliveryMethodId,
      channelId,
      externalId: 'method',
      name: methodName,
   });

   return { channelId, deliveryMethodId };
}

/** An offer without a linked product. */
export const addOffer = ({ channelId }: Shop, title: string, id = newId()) =>
   seedOffer(channelId, { id, externalId: id, title, imgSrc: `${title}.jpg` });

export const addProduct = (stock: number, syncedAt: Date | null = null) =>
   seedProduct({ externalId: newId(), stock, syncedAt });

export const link = (offerId: string, productId: string, quantity = 1) =>
   db.insert(itemsTable).values({ offerId, productId, quantity });

/** An offer whose own product has that stock. */
export async function addStockedOffer(shop: Shop, title: string, stock: number) {
   const offer = await addOffer(shop, title);

   await link(offer.id, (await addProduct(stock)).id);

   return offer;
}

type SoldItem = {
   offerId: string;
   quantity?: number;
   removedQuantity?: number;
   unitPrice?: number;
};

export type NewOrder = Partial<
   Pick<Order, 'status' | 'total' | 'recordedAt'>
> & {
   placedAt: Date;
   items?: Array<SoldItem>;
   shippedAt?: Date | null;
};

const DELIVERY_COST = 1000;

/**
 * An order as the app saves it: with a paid delivery, and with the dates and
 * the charged quantities its status needs. Returns its id. To save many, pass
 * one transaction: on a slow disk each separate save takes long.
 */
export async function placeOrder(
   { channelId, deliveryMethodId }: Shop,
   { placedAt, items = [], shippedAt = null, ...order }: NewOrder,
   target: SeedTarget = db,
): Promise<string> {
   const status = order.status ?? 'PENDING';
   const isCancelled = status === 'CANCELLED';
   const positions = items.map(
      ({ offerId, quantity = 1, removedQuantity = 0, unitPrice = 2000 }) => ({
         offerId,
         quantity,
         removedQuantity,
         unitPrice,
         left: quantity - removedQuantity,
      }),
   );
   const values = {
      externalId: newId(),
      total: positions.reduce(
         (sum, { left, unitPrice }) => sum + left * unitPrice,
         DELIVERY_COST,
      ),
      sourceUpdatedAt: placedAt,
      recordedAt: isRecorded(status) ? placedAt : null,
      cancelledAt: isCancelled ? placedAt : null,
      cancelledBy: isCancelled ? 'STAFF' : null,
      ...order,
      placedAt,
      status,
   } as const;
   const { id, buyerId } = await seedOrder(channelId, values, target);

   await target.insert(positionsTable).values([
      ...positions.map(({ left, ...position }) => ({
         ...position,
         id: newId(),
         orderId: id,
         kind: 'PRODUCT' as const,
         externalId: newId(),
         title: 'As it was called then',
         chargedQuantity: isRecorded(status) ? left : null,
      })),
      {
         id: newId(),
         orderId: id,
         kind: 'DELIVERY' as const,
         deliveryMethodId,
         title: 'Delivery',
         quantity: 1,
         unitPrice: DELIVERY_COST,
         chargedQuantity: isRecorded(status) ? 1 : null,
      },
   ]);
   await target.insert(fulfillmentsTable).values({
      id: newId(),
      orderId: id,
      status: shippedAt ? 'SHIPPED' : 'READY',
      recipientId: buyerId,
      deliveryMethodId,
      shippedAt,
   });

   return id;
}

export const cancel = (orderId: string, cancelledAt: Date) =>
   db
      .update(ordersTable)
      .set({ status: 'CANCELLED', cancelledAt, cancelledBy: 'STAFF' })
      .where(eq(ordersTable.id, orderId));

/** Money given back. Without a position it's a compensation. */
export const addRefund = (
   orderId: string,
   createdAt: Date,
   amount: number,
   positionId: string | null = null,
   target: SeedTarget = db,
) =>
   target.insert(refundsTable).values({
      id: newId(),
      orderId,
      positionId,
      quantity: positionId === null ? null : 1,
      amount,
      createdAt,
   });

/** The row of a day. */
export function dayOf<T extends { day: string }>(rows: Array<T>, day: string): T {
   const row = rows.find((r) => r.day === day);

   if (!row) {
      throw new Error(`There is no row for ${day}.`);
   }

   return row;
}
