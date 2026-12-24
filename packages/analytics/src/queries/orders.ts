import type { Tx } from '@wae/db';
import {
   deliveryMethodsTable,
   fulfillmentsTable,
   offersTable,
   ordersTable,
   positionsTable,
   refundsTable,
} from '@wae/db';
import type { Range } from '@wae/kernel';
import { chargedQuantityOf, isSale } from '@wae/kernel';
import type { Column } from 'drizzle-orm';
import { and, eq, gte, lt } from 'drizzle-orm';

/** A time that is null is in no range. */
const during = (column: Column, { from, to }: Range) =>
   and(gte(column, from), lt(column, to));

/** Orders that count as sales, by when they were placed. */
export async function readSales(tx: Tx, range: Range) {
   const orders = await tx
      .select({
         status: ordersTable.status,
         placedAt: ordersTable.placedAt,
         total: ordersTable.total,
      })
      .from(ordersTable)
      .where(during(ordersTable.placedAt, range));

   return orders.filter((order) => isSale(order));
}

export type Sale = Awaited<ReturnType<typeof readSales>>[number];

/** What was sold of each offer in those orders. */
export async function readSoldItems(tx: Tx, range: Range) {
   const rows = await tx
      .select({
         status: ordersTable.status,
         placedAt: ordersTable.placedAt,
         offerId: offersTable.id,
         quantity: positionsTable.quantity,
         removedQuantity: positionsTable.removedQuantity,
         chargedQuantity: positionsTable.chargedQuantity,
         unitPrice: positionsTable.unitPrice,
      })
      .from(ordersTable)
      .innerJoin(positionsTable, eq(positionsTable.orderId, ordersTable.id))
      // Leaves out deliveries: only a PRODUCT has an offer.
      .innerJoin(offersTable, eq(offersTable.id, positionsTable.offerId))
      .where(during(ordersTable.placedAt, range));

   return rows
      .filter((row) => isSale(row))
      .map((row) => ({
         offerId: row.offerId,
         placedAt: row.placedAt,
         units: chargedQuantityOf(row),
         unitPrice: row.unitPrice,
      }));
}

export type SoldItem = Awaited<ReturnType<typeof readSoldItems>>[number];

/** The names of the delivery methods, one for each sale. */
export async function readDeliveryNames(
   tx: Tx,
   range: Range,
): Promise<Array<string>> {
   const rows = await tx
      .select({ status: ordersTable.status, name: deliveryMethodsTable.name })
      .from(ordersTable)
      .innerJoin(
         fulfillmentsTable,
         eq(fulfillmentsTable.orderId, ordersTable.id),
      )
      .innerJoin(
         deliveryMethodsTable,
         eq(deliveryMethodsTable.id, fulfillmentsTable.deliveryMethodId),
      )
      .where(during(ordersTable.placedAt, range));

   return rows.filter((row) => isSale(row)).map(({ name }) => name);
}

/** Refunds by when staff entered them, compensation included. */
export const readRefunds = (tx: Tx, range: Range) =>
   tx
      .select({
         orderId: refundsTable.orderId,
         amount: refundsTable.amount,
         createdAt: refundsTable.createdAt,
      })
      .from(refundsTable)
      .where(during(refundsTable.createdAt, range));

export type EnteredRefund = Awaited<ReturnType<typeof readRefunds>>[number];

/** When the orders sent in the range were sent. */
export async function readSentAt(tx: Tx, range: Range): Promise<Array<Date>> {
   const rows = await tx
      .select({ shippedAt: fulfillmentsTable.shippedAt })
      .from(fulfillmentsTable)
      .where(during(fulfillmentsTable.shippedAt, range));

   return rows.flatMap(({ shippedAt }) => shippedAt ?? []);
}

/** Orders recorded in the range, whenever they were placed. */
export async function readRecordings(tx: Tx, range: Range) {
   const rows = await tx
      .select({
         placedAt: ordersTable.placedAt,
         recordedAt: ordersTable.recordedAt,
      })
      .from(ordersTable)
      .where(during(ordersTable.recordedAt, range));

   return rows.flatMap(({ placedAt, recordedAt }) =>
      recordedAt ? [{ placedAt, recordedAt }] : [],
   );
}

export type Recording = Awaited<ReturnType<typeof readRecordings>>[number];
