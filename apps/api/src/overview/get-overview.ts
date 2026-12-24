import { getAnalytics } from '@wae/analytics';
import type { Overview } from '@wae/contract';
import type { Tx } from '@wae/db';

/** The numbers of the home page, as they are at the moment. */
export const getOverview = async (tx: Tx, at: Date): Promise<Overview> => ({
   ...(await getAnalytics(tx, { at })),
   calculatedAt: at,
});
