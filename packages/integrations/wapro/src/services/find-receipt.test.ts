import { describe, expect, it } from 'vitest';
import { writeReceiptNote } from '../utils/receipt-note';
import { checkChosenReceipt, chooseReceipt } from './find-receipt';

const order = { orderId: 'our-id', channelOrderId: 'A1', total: 1230 };
const receipt = { number: 'P/1', total: 12.3, notes: writeReceiptNote(order) };

describe('chooseReceipt()', () => {
   it('finds nothing without a receipt', () => {
      expect(chooseReceipt([], order)).toBeNull();
   });

   it('uses the only receipt when it matches', () => {
      expect(chooseReceipt([receipt], order)).toBe('P/1');
   });

   it.each([
      [
         'several receipts, e.g. a copy',
         [receipt, { ...receipt, number: 'P/2' }],
         'several receipts for order A1: P/1, P/2',
      ],
      [
         'a copy that has no number yet',
         [receipt, { ...receipt, number: null }],
         'P/1, not approved yet',
      ],
      [
         'one that is not approved',
         [{ ...receipt, number: null }],
         "isn't approved yet",
      ],
      [
         'a damaged block',
         [{ ...receipt, notes: receipt.notes.replace('BEGIN', '') }],
         'Receipt P/1 mentions order A1, but the SYSTEM block',
      ],
      [
         'another total',
         [{ ...receipt, total: 10 }],
         'for 10,00 zł instead of 12,30 zł',
      ],
   ])('leaves %s to staff', (_, receipts, message) => {
      expect(() => chooseReceipt(receipts, order)).toThrow(message);
   });
});

describe('checkChosenReceipt()', () => {
   const check = (found?: typeof receipt) =>
      checkChosenReceipt(found, 'p/1', order);

   it.each([
      ['made by hand', ''],
      ["with the order's block", receipt.notes],
      ['with a damaged block', receipt.notes.replace('BEGIN', '')],
   ])('accepts a receipt %s, numbered as in WAPRO', (_, notes) => {
      expect(check({ ...receipt, notes })).toBe('P/1');
   });

   it.each([
      ['that is not in WAPRO', undefined, 'There is no receipt p/1 in WAPRO'],
      [
         "with another order's block",
         {
            ...receipt,
            notes: writeReceiptNote({ orderId: 'x', channelOrderId: 'B2' }),
         },
         'Receipt P/1 belongs to order B2',
      ],
      [
         'for another amount',
         { ...receipt, total: 10 },
         'Receipt P/1 is for 10,00 zł, but order A1 costs 12,30 zł',
      ],
   ])('refuses one %s', (_, found, message) => {
      expect(() => check(found)).toThrow(message);
   });
});
