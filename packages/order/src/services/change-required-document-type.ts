import type { Order } from '@wae/contract';
import type { Tx } from '@wae/db';
import { orderSchema } from '@wae/contract';
import * as v from 'valibot';
import { ordersTable } from '@wae/db';
import { eq } from 'drizzle-orm';
import { businessRuleViolation, invalidReference } from '@wae/error';

export const changeRequiredDocumentTypeInputSchema = v.object({
   orderId: orderSchema.entries.id,
   requiredDocumentType: orderSchema.entries.requiredDocumentType,
});

/** Staff's choice: later imports leave it alone. */
export async function changeRequiredDocumentType(
   tx: Tx,
   input: v.InferOutput<typeof changeRequiredDocumentTypeInputSchema>,
): Promise<Order> {
   const { orderId, requiredDocumentType } = input;
   const [order] = await tx
      .select()
      .from(ordersTable)
      .where(eq(ordersTable.id, orderId));

   if (!order) {
      throw invalidReference(`There is no order with such id: #${orderId}`);
   }

   if (
      order.requiredDocumentType === requiredDocumentType &&
      order.documentTypeSetByStaff
   ) {
      return order;
   }

   if (order.status !== 'PENDING') {
      throw businessRuleViolation(
         `Can't change the document type of a ${order.status} order.`,
      );
   }

   const [updatedOrder] = await tx
      .update(ordersTable)
      .set({ requiredDocumentType, documentTypeSetByStaff: true })
      .where(eq(ordersTable.id, orderId))
      .returning();

   return updatedOrder;
}
