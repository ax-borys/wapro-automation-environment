import type { Offer } from '@wae/contract';
import type { Tx } from '@wae/db';
import { offersTable } from '@wae/db';

export async function getAllOffers(tx: Tx): Promise<Array<Offer>> {
   return tx.select().from(offersTable);
}
