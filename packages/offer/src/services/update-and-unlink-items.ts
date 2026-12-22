import type { Item } from '@wae/contract';
import { idSchema, itemInputSchema } from '@wae/contract';
import type { Tx } from '@wae/db';
import { itemsTable, offersTable } from '@wae/db';
import { invalidReference } from '@wae/error';
import { and, eq } from 'drizzle-orm';
import * as v from 'valibot';

export const updateAndUnlinkItemsInputSchema = v.object({
   offerId: idSchema,
   items: v.array(v.omit(itemInputSchema, ['offerId'])),
});

export type UpdateAndUnlinkItemsInput = v.InferOutput<
   typeof updateAndUnlinkItemsInputSchema
>;

/**
 * Makes the given products the only ones of the offer. When a product is given
 * twice, the last one counts.
 */
export async function updateAndUnlinkItems(
   tx: Tx,
   itemsInput: UpdateAndUnlinkItemsInput,
): Promise<Array<Item>> {
   const [offer] = await tx
      .select({ id: offersTable.id })
      .from(offersTable)
      .where(eq(offersTable.id, itemsInput.offerId));

   if (!offer) {
      throw invalidReference(
         `Offer with id=${itemsInput.offerId} does not exist`,
      );
   }

   const inputItemsByProductId = new Map(
      itemsInput.items.map((i) => [i.productId, i]),
   );

   const currentOfferItems = await tx
      .select()
      .from(itemsTable)
      .where(eq(itemsTable.offerId, itemsInput.offerId));

   const newOfferItemsByProductId: Map<Item['productId'], Item> = new Map();

   for (const item of currentOfferItems) {
      const itemInput = inputItemsByProductId.get(item.productId);

      if (itemInput) {
         const [newItem] = await tx
            .update(itemsTable)
            .set({ quantity: itemInput.quantity })
            .where(
               and(
                  eq(itemsTable.offerId, item.offerId),
                  eq(itemsTable.productId, item.productId),
               ),
            )
            .returning();

         newOfferItemsByProductId.set(newItem.productId, newItem);
      } else {
         await tx
            .delete(itemsTable)
            .where(
               and(
                  eq(itemsTable.productId, item.productId),
                  eq(itemsTable.offerId, item.offerId),
               ),
            );
      }
   }

   const notAddedItems = [...inputItemsByProductId.values()].flatMap((i) =>
      newOfferItemsByProductId.has(i.productId)
         ? []
         : [{ ...i, offerId: itemsInput.offerId }],
   );

   if (notAddedItems.length) {
      const newItems = await tx
         .insert(itemsTable)
         .values(notAddedItems)
         .returning();

      newItems.forEach((newItem) =>
         newOfferItemsByProductId.set(newItem.productId, newItem),
      );
   }

   return [...newOfferItemsByProductId.values()];
}
