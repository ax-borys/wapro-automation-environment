import {
   db,
   importFailuresTable,
   ordersTable,
   trackedOrdersTable,
} from '@wae/db';
import {
   isTracked,
   itemsOf,
   parseChannelOrders,
   recordingCopyOf,
} from '@wae/kernel';
import type { Tx } from '@wae/db';
import type { ChannelOrder, FullOrder } from '@wae/contract';
import * as v from 'valibot';
import {
   getOrders,
   recordOrders,
   refundOrder,
   saveChannelOrders,
   saveChannelOrdersInputSchema,
} from '../index';
import type { refundOrderInputSchema } from '../index';

export const address = {
   street: 'Testowa 1',
   postalCode: '00-001',
   city: 'Warszawa',
   countryCode: 'PL',
};

export const anna = {
   firstName: 'Anna',
   lastName: 'Nowak',
   companyName: null,
   email: null,
   phoneNumber: null,
};

/** Two mugs at 18.00. */
export const mug = {
   externalId: 'line-1',
   offerExternalId: 'offer-mug',
   title: 'Mug',
   imgSrc: 'mug.jpg',
   quantity: 2,
   unitPrice: 1800,
};

/** One spoon at 5.00. */
export const spoon = {
   externalId: 'line-2',
   offerExternalId: 'offer-spoon',
   title: 'Spoon',
   imgSrc: 'spoon.jpg',
   quantity: 1,
   unitPrice: 500,
};

export const T0 = new Date('2026-12-20T10:00:00Z');
export const later = (minutes: number) =>
   new Date(T0.getTime() + minutes * 60 * 1000);

export const parcel = (number = 'TRACK-1', lines = ['line-1', 'line-2']) => ({
   externalId: number,
   trackingNumbers: [{ number, carrier: 'INPOST' }],
   positions: lines.map((externalId) => ({ externalId, quantity: null })),
});

/** Two mugs, a spoon and a delivery of 9.99, ordered by a guest. */
export const channelOrder = (
   overrides: Partial<ChannelOrder> = {},
): ChannelOrder => {
   const positions = overrides.positions ?? [mug, spoon];
   const cost = overrides.delivery?.cost ?? 999;

   return {
      externalId: 'order-1',
      placedAt: T0,
      sourceUpdatedAt: T0,
      cancelledAt: null,
      paymentType: 'PREPAID',
      buyer: { ...anna, externalId: null, address },
      recipient: { ...anna, address },
      delivery: {
         method: { externalId: 'courier', name: 'Courier' },
         cost,
         packages: 1,
         pickupPoint: null,
      },
      positions,
      shipments: [],
      payments: [
         {
            externalId: 'payment-1',
            status: 'PAID',
            amount: 5099,
            paidAt: T0,
         },
      ],
      fulfillmentStatus: 'PENDING',
      requiredDocumentType: 'RECEIPT',
      // The channel's total always matches its positions.
      total: positions.reduce((sum, p) => sum + p.quantity * p.unitPrice, cost),
      buyerNote: null,
      sellerNote: null,
      ...overrides,
   };
};

/** Saves one pull's result as the sync job does: checked at the boundary. */
export const save = (
   channelId: string,
   orders: Array<unknown>,
   recorded: Array<string> = [],
) => {
   const input = v.parse(saveChannelOrdersInputSchema, {
      channelId,
      ...parseChannelOrders(orders, new Set(recorded)),
   });

   return db.transaction((tx) => saveChannelOrders(tx, input));
};

/** Items by title, then the delivery: the database returns them by id. */
const byTitle = <T extends { kind?: string; title: string }>(a: T, b: T) =>
   (a.kind === 'DELIVERY' ? 1 : 0) - (b.kind === 'DELIVERY' ? 1 : 0) ||
   a.title.localeCompare(b.title);

export const storedOrder = async () => {
   const [{ id }] = await db.select().from(ordersTable);
   const [order] = await db.transaction((tx) => getOrders(tx, [id]));

   return {
      ...order,
      positions: order.positions.slice().sort(byTitle),
      /** With what each one holds, by title. */
      shipments: order.shipments.map((s) => ({
         ...s,
         held: itemsOf(order, s)
            .map(({ position: { title }, quantity }) => ({ title, quantity }))
            .sort(byTitle),
      })),
   };
};

/** The order as JSON, without updatedAt anywhere: every save sets it. */
export const withoutUpdatedAt = (order: FullOrder): string =>
   JSON.stringify(order, (key, field: unknown) =>
      key === 'updatedAt' ? undefined : field,
   );

/** Records the order as it is now. */
export const record = (id: string) =>
   db.transaction(async (tx) =>
      recordOrders(
         tx,
         (await getOrders(tx, [id])).map((order) => recordingCopyOf(order)),
      ),
   );

type OrderRefund = v.InferOutput<typeof refundOrderInputSchema>;

/** One refund, saved by itself. */
export const refund = (
   tx: Tx,
   { orderId, ...one }: { orderId: string } & OrderRefund['refunds'][number],
) => refundOrder(tx, { orderId, refunds: [one] });

/** The ones still fetched: ended rows stay in the table. */
export const trackedRows = async () =>
   (await db.select().from(trackedOrdersTable)).filter((row) =>
      isTracked(row),
   );
export const failureRows = () => db.select().from(importFailuresTable);

/** The order's tracking numbers, by number. */
export const numbersOf = async () =>
   new Map(
      (await storedOrder()).shipments
         .flatMap((s) => s.trackingNumbers)
         .map((n) => [n.number, n]),
   );
