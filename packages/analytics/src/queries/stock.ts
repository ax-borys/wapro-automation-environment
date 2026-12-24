import type { Tx } from '@wae/db';
import {
   itemsTable,
   ordersTable,
   positionsTable,
   productsTable,
} from '@wae/db';
import { leftQuantity } from '@wae/kernel';
import { eq, max } from 'drizzle-orm';

/**
 * How many pieces of each product the pending orders still need, through every
 * offer it's linked to. By product id.
 */
export async function readReserved(tx: Tx): Promise<Map<string, number>> {
   const rows = await tx
      .select({
         productId: itemsTable.productId,
         linkedQuantity: itemsTable.quantity,
         quantity: positionsTable.quantity,
         removedQuantity: positionsTable.removedQuantity,
      })
      .from(ordersTable)
      .innerJoin(positionsTable, eq(positionsTable.orderId, ordersTable.id))
      .innerJoin(itemsTable, eq(itemsTable.offerId, positionsTable.offerId))
      .where(eq(ordersTable.status, 'PENDING'));
   const reserved = new Map<string, number>();

   for (const row of rows) {
      reserved.set(
         row.productId,
         (reserved.get(row.productId) ?? 0) +
            leftQuantity(row) * row.linkedQuantity,
      );
   }

   return reserved;
}

/** The offers with the stock of their products. */
export const readOffers = (tx: Tx, ids: Array<string>) =>
   tx.query.offersTable.findMany({
      columns: { id: true, title: true, imgSrc: true },
      with: {
         items: {
            columns: { quantity: true },
            with: { product: { columns: { id: true, stock: true } } },
         },
      },
      where: { id: { in: ids } },
   });

export type StockedOffer = Awaited<ReturnType<typeof readOffers>>[number];

/** When the stock was last copied. null = never. */
export async function readStockSyncedAt(tx: Tx): Promise<Date | null> {
   const [{ syncedAt }] = await tx
      .select({ syncedAt: max(productsTable.syncedAt) })
      .from(productsTable);

   return syncedAt;
}
