import { describe, expect, it } from 'vitest';
import { readReceiptNote, writeReceiptNote } from './receipt-note';

const note = {
   orderId: '0193f0c4-8b2a-7c3d-9e4f-a1b2c3d4e5f6',
   channelOrderId: '5e0f1c90-dcc1-11f0-8c0f-0d5a3c1b2e4f',
};
const written = writeReceiptNote(note);

describe('the note of a receipt', () => {
   it('is a block staff recognize', () => {
      expect(written.replaceAll('\r\n', '\n')).toBe(`==========================
=-------- SYSTEM --------=
==========================
       NEVER REMOVE
--------------------------
          BEGIN
--------------------------
{
  "orderId": "0193f0c4-8b2a-7c3d-9e4f-a1b2c3d4e5f6",
  "channelOrderId": "5e0f1c90-dcc1-11f0-8c0f-0d5a3c1b2e4f"
}
--------------------------
           END
==========================`);
   });

   it("fits WAPRO's 500 characters", () => {
      expect(written.length).toBeLessThan(500);
   });

   it.each([
      ['alone', written],
      ['between the notes of staff', `Pilne!\r\n${written}\r\n---\r\nEND`],
      ['with other line ends', written.replaceAll('\r\n', '\n')],
      [
         'with lines staff made longer',
         written
            .replaceAll('-'.repeat(26), '-'.repeat(43))
            .replace('SYSTEM --------=', 'SYSTEM ----------------------='),
      ],
   ])('is read %s', (_, notes) => {
      expect(readReceiptNote(notes)).toEqual(note);
   });

   it.each([
      ['no notes', ''],
      ['an order id without the block', note.orderId],
      ['a block without its end', written.slice(0, -60)],
      ['broken JSON', written.replace('{', '')],
      ['a missing id', written.replace('"orderId"', '"order"')],
   ])('is not read from %s', (_, notes) => {
      expect(readReceiptNote(notes)).toBeNull();
   });
});
