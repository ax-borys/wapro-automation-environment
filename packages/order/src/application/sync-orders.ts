import { ordersTable } from '@wae/db';
import { mapBySrcExternalId } from '@wae/kernel';
import type { Order, Tx } from '@wae/types';
import { orderSchema } from '@wae/types';
import { eq, inArray } from 'drizzle-orm';
import * as v from 'valibot';

/** Order fields kept equal to the source. Add a field here to synchronize it too. */
const syncedFields = ['buyerNote', 'sellerNote'] as const;

const syncedValuesSchema = v.pick(orderSchema, syncedFields);

export const syncOrdersInputSchema = v.array(
   v.object({
      ...v.pick(orderSchema, ['src', 'externalId']).entries,
      ...syncedValuesSchema.entries,
   }),
);

type SyncOrdersInput = v.InferOutput<typeof syncOrdersInputSchema>;

/**
 * Brings the synced fields of stored orders up to date with the source and
 * returns the orders that changed. Orders that aren't stored are skipped, and
 * unchanged ones aren't written, so it is safe to repeat. When an order is given
 * more than once, the last one counts.
 */
export async function syncOrders(
   tx: Tx,
   input: SyncOrdersInput,
): Promise<Array<Order>> {
   if (!input.length) {
      return [];
   }

   const [incomingOrders, key] = mapBySrcExternalId(input);

   // The same external id may exist in several sources: matched by key below.
   const storedOrders = await tx
      .select()
      .from(ordersTable)
      .where(
         inArray(ordersTable.externalId, [
            ...new Set(input.map((order) => order.externalId)),
         ]),
      );

   const updatedOrders: Array<Order> = [];

   for (const stored of storedOrders) {
      const incoming = incomingOrders.get(key(stored.src, stored.externalId));

      if (!incoming) {
         continue;
      }

      // Picks the synced fields only, whatever else the caller passed.
      const values = v.parse(syncedValuesSchema, incoming);

      if (syncedFields.every((field) => values[field] === stored[field])) {
         continue;
      }

      const updated = await tx
         .update(ordersTable)
         .set(values)
         .where(eq(ordersTable.id, stored.id))
         .returning();

      updatedOrders.push(...updated);
   }

   return updatedOrders;
}
