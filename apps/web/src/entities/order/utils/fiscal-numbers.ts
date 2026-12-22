import { canMoveOrder } from '@wae/kernel';
import type { OrderModel } from '../types';

/** 48213 → "W048213", as printed on the receipt. */
export const formatFiscalNumber = (number: number): string =>
   `W${String(number).padStart(6, '0')}`;

/** "W048213" → "48213", as typed. */
export const fiscalNumberDigits = (fiscalNumber: string | null): string =>
   fiscalNumber ? String(Number(fiscalNumber.replaceAll(/\D/g, ''))) : '';

/**
 * Numbers for the receipts after `orderId`, counting up from its number: a
 * cash register numbers them in the order they're printed. Orders that don't
 * get a receipt now (cancelled, on hold, recorded) don't use up a number.
 */
export function followingFiscalNumbers(
   orders: Array<OrderModel>,
   orderId: OrderModel['id'],
   number: number,
): Array<{ id: OrderModel['id']; fiscalNumber: string }> {
   const index = orders.findIndex((order) => order.id === orderId);

   if (index === -1) {
      return [];
   }

   const following = orders
      .slice(index + 1)
      .filter(
         ({ original, isRecording }) =>
            original.requiredDocumentType === 'RECEIPT' &&
            canMoveOrder(original, 'record') &&
            !isRecording,
      );

   return following.map(({ id }, i) => ({
      id,
      fiscalNumber: formatFiscalNumber(number + i + 1),
   }));
}
