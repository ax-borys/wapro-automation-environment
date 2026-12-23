import { and, eq, like } from 'drizzle-orm';
import { formatGrosze } from '@wae/lib';
import type { Tx } from '../db';
import { tradeDocumentsTable } from '../db/schema';
import { errorOccured } from '../errors';
import type { ReceiptNote } from '../utils/receipt-note';
import { readReceiptNote } from '../utils/receipt-note';

type ExpectedReceipt = ReceiptNote & {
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
            'SYSTEM block in their notes.',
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
 * The number of the receipt WAPRO already has for the order, e.g. when the
 * app stopped before saving it, or null.
 */
export async function findReceipt(
   tx: Tx,
   /** `typeId` is WAPRO's document type of receipts. */
   { companyId, typeId }: { companyId: number; typeId: number },
   expected: ExpectedReceipt,
): Promise<string | null> {
   const receipts = await tx
      .select({
         number: tradeDocumentsTable.number,
         total: tradeDocumentsTable.total,
         notes: tradeDocumentsTable.notes,
      })
      .from(tradeDocumentsTable)
      .where(
         and(
            eq(tradeDocumentsTable.companyId, companyId),
            eq(tradeDocumentsTable.typeId, typeId),
            like(tradeDocumentsTable.notes, `%${expected.orderId}%`),
         ),
      );

   return chooseReceipt(receipts, expected);
}
