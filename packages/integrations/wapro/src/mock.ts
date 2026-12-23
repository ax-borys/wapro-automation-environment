import { errorOccured } from './errors';
import type { ExpectedReceipt } from './services/find-receipt';
import type { ReceiptInput, ReceiptNumbers } from './services/record-receipts';

/**
 * A fake WAPRO for WAPRO_MOCKING_SERVICE_MODE: a few products, receipts that
 * only get a number, an invoice for every number that starts with FV, and a
 * receipt that fits any order for every number that starts with P/.
 */
const PRODUCTS = Array.from({ length: 15 }, (_, i) => ({
   id: i + 1,
   name: i === 0 ? 'Dostawa' : `Produkt testowy #${i}`,
   tax: i % 5 === 4 ? '8' : '23',
   stock: i * 10,
}));

export const checkWapro = () => Promise.resolve();

export const getProducts = () => Promise.resolve(PRODUCTS);

export const hasDocumentWithNumber = (number: string) =>
   Promise.resolve(number.startsWith('FV'));

export function checkReceipt(
   _companyId: number,
   number: string,
   _expected: ExpectedReceipt,
): Promise<string> {
   return number.startsWith('P/')
      ? Promise.resolve(number)
      : Promise.reject(
           errorOccured('CONFLICT', `There is no receipt ${number} in WAPRO.`),
        );
}

// Different after a restart, because the numbers stay in our database.
const series = Date.now().toString(36).toUpperCase();
const recorded = new Map<string, string>();
let count = 0;

/** Like the real one: an order that has a receipt keeps it. */
export async function recordReceipts<T>(
   receipts: Array<ReceiptInput>,
   save: (numbers: ReceiptNumbers) => Promise<T>,
): Promise<T> {
   const numbers = new Map(
      receipts.map(({ orderId }) => {
         count += 1;
         return [
            orderId,
            recorded.get(orderId) ?? `PR MOCK ${series}/${count}`,
         ];
      }),
   );
   const saved = await save(numbers);

   for (const [orderId, number] of numbers) {
      recorded.set(orderId, number);
   }

   return saved;
}
