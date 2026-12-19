import { db, offersTable } from '@wae/db';
import type { Offer } from '../schemas';

export async function getAllOffers(): Promise<Array<Offer>> {
   const result = await db.transaction(
      async (tx) => await tx.select().from(offersTable),
   );

   return result;
}
