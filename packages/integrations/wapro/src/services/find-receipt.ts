import type { SQL } from 'drizzle-orm';
import { and, eq, like } from 'drizzle-orm';
import { formatGrosze } from '@wae/lib';
import type { Tx } from '../db';
import { askWapro } from '../db';
import { tradeDocumentsTable, tradeDocumentTypesTable } from '../db/schema';
import { errorOccured } from '../errors';
import type { ReceiptNote } from '../utils/receipt-note';
import { readReceiptNote } from '../utils/receipt-note';

export const RECEIPT_TYPE = 'PR';

export type ExpectedReceipt = ReceiptNote & {
   /** In grosze. */
   total: number;
};

type FoundReceipt = {
   number: string | null;
   /** In PLN. */
   total: number;
   notes: string | null;
};

const HOW_TO_FIX =
   'Correct it in WAPRO, or delete it or the SYSTEM block in its notes to get ' +
   'a new one.';

/**
 * The number of the order's receipt, out of those whose notes mention it, or
 * null without any. Whatever is unclear, or doesn't match the order, is for
 * staff to decide.
 */
export function chooseReceipt(
   receipts: Array<FoundReceipt>,
   { orderId, channelOrderId, total }: ExpectedReceipt,
): string | null {
   if (!receipts.length) {
      return null;
   }

   if (receipts.length > 1) {
      const numbers = receipts.map(({ number }) => number ?? 'not approved yet');

      // WAPRO copies the notes together with a receipt.
      throw errorOccured(
         'CONFLICT',
         `WAPRO has several receipts for order ${channelOrderId}: ` +
            `${numbers.join(', ')}. Keep one, and delete the others or the ` +
            'SYSTEM block in their notes, or enter the number of the right one.',
      );
   }

   const [receipt] = receipts;

   if (receipt.number === null) {
      throw errorOccured(
         'CONFLICT',
         `WAPRO has a receipt for order ${channelOrderId} that isn't approved ` +
            'yet. Approve or delete it.',
      );
   }

   if (readReceiptNote(receipt.notes ?? '')?.orderId !== orderId) {
      throw errorOccured(
         'CONFLICT',
         `Receipt ${receipt.number} mentions order ${channelOrderId}, but the ` +
            `SYSTEM block in its notes is damaged. ${HOW_TO_FIX}`,
      );
   }

   const receiptTotal = Math.round(receipt.total * 100);

   if (receiptTotal !== total) {
      throw errorOccured(
         'CONFLICT',
         `WAPRO already has receipt ${receipt.number} for order ` +
            `${channelOrderId}, but for ${formatGrosze(receiptTotal)} instead ` +
            `of ${formatGrosze(total)}. ${HOW_TO_FIX}`,
      );
   }

   return receipt.number;
}

/**
 * The number of the receipt staff chose, as WAPRO writes it. They may have
 * made it by hand, so it needs no SYSTEM block, only not another order's.
 */
export function checkChosenReceipt(
   receipt: FoundReceipt | undefined,
   number: string,
   { orderId, channelOrderId, total }: ExpectedReceipt,
): string {
   if (!receipt?.number) {
      throw errorOccured('CONFLICT', `There is no receipt ${number} in WAPRO.`);
   }

   const note = readReceiptNote(receipt.notes ?? '');

   if (note && note.orderId !== orderId) {
      throw errorOccured(
         'CONFLICT',
         `Receipt ${receipt.number} belongs to order ${note.channelOrderId}. If ` +
            'it only has a copy of its notes, delete the SYSTEM block there.',
      );
   }

   const receiptTotal = Math.round(receipt.total * 100);

   if (receiptTotal !== total) {
      throw errorOccured(
         'CONFLICT',
         `Receipt ${receipt.number} is for ${formatGrosze(receiptTotal)}, but ` +
            `order ${channelOrderId} costs ${formatGrosze(total)}.`,
      );
   }

   return receipt.number;
}

const getReceipts = (
   source: Pick<Tx, 'select'>,
   companyId: number,
   condition: SQL,
): Promise<Array<FoundReceipt>> =>
   source
      .select({
         number: tradeDocumentsTable.number,
         total: tradeDocumentsTable.total,
         notes: tradeDocumentsTable.notes,
      })
      .from(tradeDocumentsTable)
      .innerJoin(
         tradeDocumentTypesTable,
         eq(tradeDocumentTypesTable.id, tradeDocumentsTable.typeId),
      )
      .where(
         and(
            eq(tradeDocumentsTable.companyId, companyId),
            eq(tradeDocumentTypesTable.signature, RECEIPT_TYPE),
            condition,
         ),
      );

/**
 * The number of the receipt WAPRO already has for the order, e.g. when the
 * app stopped before saving it, or null.
 */
export const findReceipt = async (
   tx: Tx,
   companyId: number,
   expected: ExpectedReceipt,
): Promise<string | null> =>
   chooseReceipt(
      await getReceipts(
         tx,
         companyId,
         like(tradeDocumentsTable.notes, `%${expected.orderId}%`),
      ),
      expected,
   );

/** Checks that the receipt staff chose can be the order's. Only reads. */
export async function checkReceipt(
   companyId: number,
   number: string,
   expected: ExpectedReceipt,
): Promise<string> {
   const [receipt] = await askWapro((db) =>
      getReceipts(db, companyId, eq(tradeDocumentsTable.number, number)),
   );

   return checkChosenReceipt(receipt, number, expected);
}
