import { eq } from 'drizzle-orm';
import { askWapro } from '../db';
import { tradeDocumentsTable } from '../db/schema';

/** Whether WAPRO has a trade document, e.g. an invoice, with the number. */
export async function hasDocumentWithNumber(number: string): Promise<boolean> {
   const documents = await askWapro((db) =>
      db
         .select({ id: tradeDocumentsTable.id })
         .from(tradeDocumentsTable)
         .where(eq(tradeDocumentsTable.number, number)),
   );

   return documents.length > 0;
}
