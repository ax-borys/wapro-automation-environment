import type { Channel, DeliveryMethod, Product } from '@wae/contract';
import { idSchema } from '@wae/contract';
import type { Tx } from '@wae/db';
import { deliveryMethodsTable, productsTable } from '@wae/db';
import { invalidReference } from '@wae/error';
import { eq } from 'drizzle-orm';
import * as v from 'valibot';

export type MappedDeliveryMethod = DeliveryMethod & {
   channel: Pick<Channel, 'name'>;
   /** null = not mapped: its paid orders can't be recorded. */
   product: Product | null;
};

const relations = {
   channel: { columns: { name: true } },
   product: true,
} as const;

/** The ones without a product first. */
export const getDeliveryMethods = (
   tx: Tx,
): Promise<Array<MappedDeliveryMethod>> =>
   tx.query.deliveryMethodsTable.findMany({
      with: relations,
      orderBy: { productId: 'asc', name: 'asc' },
   });

export const mapDeliveryMethodInputSchema = v.object({
   deliveryMethodId: idSchema,
   /** The product on the receipt. null = remove it. */
   productId: v.nullable(idSchema),
});

export async function mapDeliveryMethod(
   tx: Tx,
   {
      deliveryMethodId,
      productId,
   }: v.InferOutput<typeof mapDeliveryMethodInputSchema>,
): Promise<MappedDeliveryMethod> {
   if (productId !== null) {
      const [product] = await tx
         .select({ id: productsTable.id })
         .from(productsTable)
         .where(eq(productsTable.id, productId));

      if (!product) {
         throw invalidReference(
            `There is no product with such id: #${productId}`,
         );
      }
   }

   await tx
      .update(deliveryMethodsTable)
      .set({ productId })
      .where(eq(deliveryMethodsTable.id, deliveryMethodId));

   const method = await tx.query.deliveryMethodsTable.findFirst({
      where: { id: deliveryMethodId },
      with: relations,
   });

   if (!method) {
      throw invalidReference(
         `There is no delivery method with such id: #${deliveryMethodId}`,
      );
   }

   return method;
}
