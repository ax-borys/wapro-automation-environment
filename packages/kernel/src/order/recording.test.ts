import type { RecordingCopy } from '@wae/contract';
import { recordingDifferences } from './recording';

const mug = {
   positionId: 'mug',
   title: 'Mug',
   quantity: 2,
   unitPrice: 1800,
   products: [{ productId: 'p', quantity: 1 }],
};

const seen: RecordingCopy = {
   orderId: 'order',
   documentType: 'RECEIPT',
   paymentType: 'PREPAID',
   total: 3600,
   positions: [mug],
};

describe('recordingDifferences()', () => {
   it('finds nothing in the same order', () => {
      expect(recordingDifferences(seen, structuredClone(seen))).toEqual([]);
   });

   it.each<[string, Partial<RecordingCopy>, string]>([
      [
         'fewer items',
         { positions: [{ ...mug, quantity: 1 }] },
         'Mug: 1 item, not 2',
      ],
      ['an item that is gone', { positions: [] }, 'Mug: 0 items, not 2'],
      [
         'a new item',
         { positions: [mug, { ...mug, positionId: 'new', title: 'Spoon' }] },
         'Spoon: 2 items, not 0',
      ],
      [
         'another price',
         { positions: [{ ...mug, unitPrice: 1700 }] },
         'Mug costs 17,00 zł, not 18,00 zł',
      ],
      [
         'other products',
         { positions: [{ ...mug, products: [] }] },
         'Mug is linked to other products',
      ],
      ['the document', { documentType: 'INVOICE' }, 'INVOICE, not RECEIPT'],
      ['the payment', { paymentType: 'POSTPAID' }, 'POSTPAID, not PREPAID'],
      ['the total', { total: 3500 }, 'the total is 35,00 zł, not 36,00 zł'],
   ])('names %s', (_, change, expected) => {
      const differences = recordingDifferences(seen, { ...seen, ...change });

      expect(differences).toEqual([expect.stringContaining(expected)]);
   });
});
