import type { Receipt, WaproConfig } from '@wae/contract';
import { idSchema } from '@wae/contract';
import type { Tx } from '@wae/db';
import { receiptsTable } from '@wae/db';
import {
   businessRuleViolation,
   conflict,
   invalidReference,
} from '@wae/error';
import { newId } from '@wae/lib';
import type { ReceiptInput } from '@wae/wapro';
import { recordReceipts } from '@wae/wapro';
import { inArray } from 'drizzle-orm';
import * as v from 'valibot';
import { paymentDeadline } from '../utils/payment-deadline';
import { receiptPositions } from '../utils/receipt-positions';
import { assertFiscalNumberFree } from './fiscal-numbers';

export const fiscalNumberSchema = v.pipe(
   v.string(),
   v.trim(),
   v.nonEmpty('Enter a fiscal number.'),
);

export const createReceiptInputSchema = v.object({
   orderId: idSchema,
   fiscalNumber: fiscalNumberSchema,
});

const isUnique = <T>(values: Array<T>) =>
   new Set(values).size === values.length;

export const createReceiptsInputSchema = v.pipe(
   v.array(createReceiptInputSchema),
   v.nonEmpty(),
   v.check(
      (receipts) => isUnique(receipts.map((r) => r.orderId)),
      'An order gets one receipt.',
   ),
   v.check(
      (receipts) => isUnique(receipts.map((r) => r.fiscalNumber)),
      'Each receipt needs its own fiscal number.',
   ),
);

export type CreateReceiptInput = v.InferOutput<typeof createReceiptInputSchema>;

const loadOrders = (tx: Tx, ids: Array<string>) =>
   tx.query.ordersTable.findMany({
      with: {
         positions: {
            with: {
               offer: { with: { items: { with: { product: true } } } },
               deliveryMethod: { with: { product: true } },
            },
         },
      },
      where: { id: { in: ids } },
   });

type LoadedOrder = Awaited<ReturnType<typeof loadOrders>>[number];

function toWaproReceipt(
   order: LoadedOrder,
   config: WaproConfig,
   now: Date,
): ReceiptInput {
   return {
      ...config,
      id: order.id,
      deposit: 0,
      paymentDeadline: paymentDeadline(order.paymentType, now),
      paymentFormat: order.paymentType === 'PREPAID' ? 'przedpłata' : 'pobranie',
      pricingType: 'Brutto',
      positions: receiptPositions(order),
   };
}

/**
 * Creates the orders' receipts, in WAPRO and here, all or none. Our
 * transaction commits right after WAPRO's, so make this its last write. An
 * order that has a receipt with the same fiscal number keeps it.
 */
export async function createReceipts(
   tx: Tx,
   input: Array<CreateReceiptInput>,
   config: WaproConfig,
): Promise<Array<Receipt>> {
   const saved = await tx
      .select()
      .from(receiptsTable)
      .where(
         inArray(
            receiptsTable.orderId,
            input.map((receipt) => receipt.orderId),
         ),
      );
   const savedByOrder = new Map(saved.map((r) => [r.orderId, r]));
   const missing: Array<CreateReceiptInput> = [];

   for (const receipt of input) {
      const existing = savedByOrder.get(receipt.orderId);

      if (!existing) {
         await assertFiscalNumberFree(tx, receipt);
         missing.push(receipt);
      } else if (existing.fiscalNumber !== receipt.fiscalNumber) {
         throw conflict(
            `The order already has receipt ${existing.number} with fiscal ` +
               `number ${existing.fiscalNumber}.`,
         );
      }
   }

   if (!missing.length) {
      return saved;
   }

   const orders = new Map(
      (
         await loadOrders(
            tx,
            missing.map((receipt) => receipt.orderId),
         )
      ).map((order) => [order.id, order]),
   );
   const now = new Date();
   const waproReceipts = missing.map(({ orderId }) => {
      const order = orders.get(orderId);

      if (!order) {
         throw invalidReference(`There is no order with such id: #${orderId}`);
      }

      if (order.requiredDocumentType !== 'RECEIPT') {
         throw businessRuleViolation(
            `Order ${order.externalId} needs an invoice, not a receipt.`,
         );
      }

      return toWaproReceipt(order, config, now);
   });

   const created = await recordReceipts(waproReceipts, (numbers) =>
      tx
         .insert(receiptsTable)
         .values(
            missing.map(({ orderId, fiscalNumber }) => {
               const number = numbers.get(orderId);

               if (!number) {
                  throw new Error(`WAPRO gave order #${orderId} no receipt.`);
               }

               return { id: newId(), orderId, number, fiscalNumber };
            }),
         )
         .returning(),
   );

   return [...saved, ...created];
}
