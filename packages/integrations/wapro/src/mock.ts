import type { ReceiptInput, ReceiptNumbers } from './services/record-receipts';

/**
 * A fake WAPRO for WAPRO_MOCKING_SERVICE_MODE: a few products, receipts that
 * only get a number, and an invoice for every number that starts with FV.
 */
const PRODUCTS = Array.from({ length: 15 }, (_, i) => ({
   id: i + 1,
   name: i === 0 ? 'Dostawa' : `Produkt testowy #${i}`,
   tax: i % 5 === 4 ? '8' : '23',
   stock: i * 10,
}));

export const getProducts = () => Promise.resolve(PRODUCTS);

export const hasDocumentWithNumber = (number: string) =>
   Promise.resolve(number.startsWith('FV'));

// Different after a restart, because the numbers stay in our database.
const series = Date.now().toString(36).toUpperCase();
let count = 0;

export function recordReceipts<T>(
   receipts: Array<ReceiptInput>,
   save: (numbers: ReceiptNumbers) => Promise<T>,
): Promise<T> {
   return save(
      new Map(
         receipts.map(({ id }) => {
            count += 1;
            return [id, `PR MOCK ${series}/${count}`];
         }),
      ),
   );
}
