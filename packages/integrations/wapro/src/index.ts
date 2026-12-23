export type {
   ReceiptInput,
   ReceiptNumbers,
   ReceiptPosition,
} from './services/record-receipts';

// Only 'true' turns it on: Boolean('false') would be true as well.
export const isWaproMocked =
   process.env.WAPRO_MOCKING_SERVICE_MODE === 'true';

export const {
   checkReceipt,
   checkWapro,
   getProducts,
   hasDocumentWithNumber,
   recordReceipts,
} = isWaproMocked ? await import('./mock') : await import('./services');

export { closeConnection, initDb as initWaproDb } from './db';
export { WaproError } from './errors';
