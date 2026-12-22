import type { Item } from '@wae/contract';
import { itemInputSchema } from '@wae/contract';
import type { Tx } from '@wae/db';
import { itemsTable } from '@wae/db';
import { conflict } from '@wae/error';
import { and, eq, or } from 'drizzle-orm';
import * as v from 'valibot';

export const addItemsInputSchema = v.pipe(
   v.array(itemInputSchema),
   v.nonEmpty(),
);

export type AddItemsInput = v.InferOutput<typeof addItemsInputSchema>;

/**
 * Links products to offers. A link that exists with the same quantity is left
 * alone; use updateAndUnlinkItems() to change one.
 */
export async function addItems(
   tx: Tx,
   input: AddItemsInput,
): Promise<Array<Item>> {
   await tx.insert(itemsTable).values(input).onConflictDoNothing();

   const items = await tx
      .select()
      .from(itemsTable)
      .where(
         or(
            ...input.map((item) =>
               and(
                  eq(itemsTable.offerId, item.offerId),
                  eq(itemsTable.productId, item.productId),
               ),
            ),
         ),
      );

   for (const { offerId, productId, quantity } of input) {
      const isSaved = items.some(
         (item) =>
            item.offerId === offerId &&
            item.productId === productId &&
            item.quantity === quantity,
      );

      if (!isSaved) {
         throw conflict(
            `Product #${productId} is linked to offer #${offerId} already, ` +
               'with another quantity.',
         );
      }
   }

   return items;
}
