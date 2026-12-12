import type { WaproConfig, Mapping, Tx } from '@wae/types';
import { orderWithPositionsWithOfferSchema, receiptSchema } from '@wae/types';
import type { RecordReceiptOutput } from '@wae/wapro';
import { dbWapro, recordReceipt } from '@wae/wapro';
import * as v from 'valibot';
import { receiptsTable } from '@wae/db';
import { createInsertSchema } from 'drizzle-orm/valibot';
import type { GenerateReceiptInput } from '../schema';
import { generateReceipts } from './generate-receipts';
import type { SaveReceiptInput } from './save-receipts';
import { saveReceiptInputSchema, saveReceipts } from './save-receipts';
import currency from 'currency.js';
import { waproErrorOccured } from '../errors';
import { businessRuleViolation, invalidReference } from '@wae/error';

const receiptInputSchema = createInsertSchema(receiptsTable);

export const createReceiptInputSchema = v.object({
   ...v.omit(saveReceiptInputSchema, ['number', 'fiscalNumber', 'positions'])
      .entries,
   fiscalNumber: v.nonNullish(receiptInputSchema.entries.fiscalNumber),
});

export const createReceiptsInputSchema = v.pipe(
   v.array(createReceiptInputSchema),
   v.nonEmpty(),
);

export const createReceiptReturnSchema = receiptSchema;

export type CreateReceiptInput = v.InferOutput<typeof createReceiptInputSchema>;
export type CreateReceiptReturnOutput = v.InferOutput<
   typeof createReceiptReturnSchema
>;

export async function createReceipts(
   tx: Tx,
   receiptsInput: Array<CreateReceiptInput>,
   config: WaproConfig,
): Promise<Array<CreateReceiptReturnOutput>> {
   const orders = await tx.query.ordersTable.findMany({
      with: {
         positions: {
            with: {
               offer: {
                  with: {
                     items: {
                        with: {
                           product: true,
                        },
                     },
                  },
               },
            },
         },
      },
      where: {
         id: {
            in: receiptsInput.map((receipt) => receipt.orderId),
         },
      },
   });

   const mappedOrders = new Map(orders.map((order) => [order.id, order]));

   // check whether each receipt input has created order
   for (const receipt of receiptsInput) {
      const order = mappedOrders.get(receipt.orderId);

      if (!order) {
         throw invalidReference(
            `Order with id=${receipt.orderId} does not exist.`,
         );
      }

      // check whether order requires receipt
      if (order.requiredDocumentType !== 'RECEIPT') {
         throw businessRuleViolation(
            `Order with id=${order.id} and externalId=${order.externalId} does not require receipt.`,
         );
      }
   }

   const taggedReceiptsInput: Array<
      CreateReceiptInput & { clientTag: string }
   > = receiptsInput.map((receipt, i) => ({
      ...receipt,
      clientTag: String(i),
   }));

   const generateReceiptsInput: Array<GenerateReceiptInput> =
      taggedReceiptsInput.map((receipt) => {
         const order = v.parse(
            orderWithPositionsWithOfferSchema,
            mappedOrders.get(receipt.orderId),
         );

         return {
            id: Number(receipt.clientTag),
            paymentMethod: order.paymentMethod,
            items: order.positions.map((position) => ({
               offerId: String(position.offer.id),
               price: currency(position.price, { fromCents: true }).value,
               quantity: position.quantity,
            })),
            total: currency(order.totalToPay, { fromCents: true }).value,
         };
      });

   const itemsWithDuplicates = orders.flatMap((order) =>
      order.positions.flatMap((position) => position.offer.items),
   );

   const items = [
      ...new Set(itemsWithDuplicates.map((item) => JSON.stringify(item))),
   ].map((item) => JSON.parse(item) as (typeof itemsWithDuplicates)[number]);

   const generateReceiptsMap: Mapping = {};

   items.forEach((item) => {
      const record = generateReceiptsMap[item.offerId];
      const data: Mapping[string]['products'][number] = {
         quantity: item.quantity,
         sid: Number(item.product.externalId),
         vat: String(item.product.tax) as '0' | '8' | '23',
      };

      if (record) {
         record.products.push(data);
      } else {
         generateReceiptsMap[item.offerId] = {
            offerName: item.product.name,
            products: [data],
         };
      }
   });

   const generatedReceipts = generateReceipts(
      generateReceiptsInput,
      generateReceiptsMap,
      config,
   );

   try {
      const savedReceipts = await dbWapro.transaction(async (tx2) => {
         const receiptsInfo: Record<number, RecordReceiptOutput> = {};

         for (const generatedReceipt of generatedReceipts) {
            const result = await recordReceipt(tx2, generatedReceipt);
            receiptsInfo[result.id] = result;
         }

         const saveReceiptsInput: Array<SaveReceiptInput> =
            taggedReceiptsInput.map((receipt) => {
               return {
                  ...receipt,
                  number: receiptsInfo[Number(receipt.clientTag)].receiptNumber,
                  positions: v
                     .parse(
                        orderWithPositionsWithOfferSchema,
                        mappedOrders.get(receipt.orderId),
                     )
                     .positions.map((position) => ({
                        offerId: position.offerId,
                     })),
               };
            });

         return await saveReceipts(tx, saveReceiptsInput);
      });

      return v.parse(v.array(createReceiptReturnSchema), savedReceipts);
   } catch (error) {
      const validatedError = v.safeParse(
         v.object({
            originalError: v.object({
               precedingErrors: v.array(
                  v.object({
                     originalError: v.object({
                        info: v.object({
                           message: v.nullable(v.string()),
                        }),
                     }),
                  }),
               ),
            }),
         }),
         error,
      );

      if (validatedError.success) {
         const msg =
            validatedError.output.originalError.precedingErrors[0].originalError
               .info.message || 'Message is not provided.';

         throw waproErrorOccured('CONFLICT', msg);
      } else {
         console.error(JSON.stringify(error, null, 2));
         throw error;
      }
   }
}
