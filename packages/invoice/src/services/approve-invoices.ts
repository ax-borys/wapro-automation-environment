import type { Invoice } from '@wae/contract';
import { idSchema } from '@wae/contract';
import type { Tx } from '@wae/db';
import { invoicesTable, ordersTable } from '@wae/db';
import {
   businessRuleViolation,
   conflict,
   invalidReference,
} from '@wae/error';
import { newId } from '@wae/lib';
import { hasDocumentWithNumber } from '@wae/wapro';
import { eq, or } from 'drizzle-orm';
import * as v from 'valibot';

export const approveInvoiceInputSchema = v.object({
   orderId: idSchema,
   number: v.pipe(
      v.string(),
      v.trim(),
      v.nonEmpty('Enter an invoice number.'),
   ),
});

export const approveInvoicesInputSchema = v.pipe(
   v.array(approveInvoiceInputSchema),
   v.nonEmpty(),
);

export type ApproveInvoiceInput = v.InferOutput<
   typeof approveInvoiceInputSchema
>;

async function approveInvoice(
   tx: Tx,
   { orderId, number }: ApproveInvoiceInput,
): Promise<Invoice> {
   const [existing] = await tx
      .select()
      .from(invoicesTable)
      .where(
         or(
            eq(invoicesTable.orderId, orderId),
            eq(invoicesTable.number, number),
         ),
      );

   if (existing) {
      if (existing.orderId === orderId && existing.number === number) {
         return existing;
      }

      throw conflict(
         existing.orderId === orderId
            ? `The order already has invoice ${existing.number}.`
            : `Invoice ${number} belongs to another order.`,
      );
   }

   const [order] = await tx
      .select()
      .from(ordersTable)
      .where(eq(ordersTable.id, orderId));

   if (!order) {
      throw invalidReference(`There is no order with such id: #${orderId}`);
   }

   if (order.requiredDocumentType !== 'INVOICE') {
      throw businessRuleViolation(
         `Order ${order.externalId} needs a receipt, not an invoice.`,
      );
   }

   if (!(await hasDocumentWithNumber(number))) {
      throw businessRuleViolation(`There is no invoice ${number} in WAPRO.`);
   }

   const [invoice] = await tx
      .insert(invoicesTable)
      .values({ id: newId(), orderId, number })
      .returning();

   return invoice;
}

/**
 * Links orders to invoices that staff issued in WAPRO. An order linked to the
 * same invoice already keeps it.
 */
export async function approveInvoices(
   tx: Tx,
   input: Array<ApproveInvoiceInput>,
): Promise<Array<Invoice>> {
   const invoices: Array<Invoice> = [];

   for (const invoice of input) {
      invoices.push(await approveInvoice(tx, invoice));
   }

   return invoices;
}
