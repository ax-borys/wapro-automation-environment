import { positionsTable, receiptsTable } from '@wae/db';
import * as v from 'valibot';
import type { Position } from '@wae/contract';
import type { Tx } from '@wae/db';
import {
   positionInputSchema,
   positionSchema,
   receiptInputSchema,
   receiptSchema,
} from '@wae/contract';
import { and, eq, or } from 'drizzle-orm';
import { businessRuleViolation } from '@wae/error';

// A separator keeps ids apart: without one, (1, 23) and (12, 3) collide.
const positionKey = (orderId: string | number, offerId: string | number) =>
   `${orderId}:${offerId}`;

export const saveReceiptInputSchema = v.object({
   ...v.omit(receiptInputSchema, ['id', 'createdAt', 'clientTag']).entries,
   positions: v.pipe(
      v.array(
         v.object({
            ...v.omit(positionInputSchema, [
               'receiptId',
               'price',
               'clientTag',
               'quantity',
               'orderId',
               'imgSrc',
               'title',
               'invoiceId',
            ]).entries,
         }),
      ),
      v.nonEmpty(),
   ),
});

export const saveReceiptOutputSchema = v.object({
   ...receiptSchema.entries,
   positions: v.array(
      v.object({
         ...positionSchema.entries,
         receiptId: receiptSchema.entries.id,
      }),
   ),
});

export type SaveReceiptInput = v.InferInput<typeof saveReceiptInputSchema>;
export type SaveReceiptReturnInput = v.InferInput<
   typeof saveReceiptOutputSchema
>;
export type SaveReceiptReturnOutput = v.InferOutput<
   typeof saveReceiptOutputSchema
>;

export async function saveReceipts(
   tx: Tx,
   receiptsInput: Array<SaveReceiptInput>,
): Promise<Array<SaveReceiptReturnOutput>> {
   return await tx.transaction(async () => {
      const taggedInput: Array<
         Omit<SaveReceiptInput, 'positions'> & {
            clientTag: string;
            positions: Array<
               SaveReceiptInput['positions'][number] & {
                  clientTag: string;
               }
            >;
         }
      > = receiptsInput.map((receipt, i) => ({
         ...receipt,
         clientTag: String(i),
         positions: receipt.positions.map((position) => ({
            ...position,
            clientTag: String(i),
         })),
      }));

      const receipts = await tx
         .insert(receiptsTable)
         .values(taggedInput)
         .returning();

      const mappedReceipts = new Map(
         receipts.map((receipt) => [receipt.clientTag, receipt]),
      );

      const positionsCondition = or(
         ...taggedInput.flatMap((receipt) =>
            receipt.positions.map((position) =>
               and(
                  eq(positionsTable.orderId, receipt.orderId),
                  eq(positionsTable.offerId, position.offerId),
               ),
            ),
         ),
      );

      const positions = await tx
         .select()
         .from(positionsTable)
         .where(positionsCondition);

      const mappedPositions = new Map(
         positions.map((i) => [positionKey(i.orderId, i.offerId), i]),
      );

      const updatedPositions: Array<Position> = [];
      for (const taggedPosition of taggedInput.flatMap((i) => i.positions)) {
         const receipt = v.parse(
            receiptSchema,
            mappedReceipts.get(taggedPosition.clientTag),
         );

         const position = mappedPositions.get(
            positionKey(receipt.orderId, taggedPosition.offerId),
         );

         if (!position) {
            throw businessRuleViolation(
               `Position with offerId=${taggedPosition.offerId} has not been created for order with id=${receipt.orderId}.`,
            );
         }

         const [updatedPosition] = await tx
            .update(positionsTable)
            .set({ receiptId: receipt.id })
            .where(
               and(
                  eq(positionsTable.offerId, position.offerId),
                  eq(positionsTable.orderId, position.orderId),
               ),
            )
            .returning();

         updatedPositions.push(updatedPosition);
      }

      const result = receipts.map((receipt) => ({
         ...receipt,
         positions: updatedPositions.filter(
            (position) => position.clientTag === receipt.clientTag,
         ),
      }));

      const validatedResult = v.parse(v.array(saveReceiptOutputSchema), result);

      return validatedResult;
   });
}
