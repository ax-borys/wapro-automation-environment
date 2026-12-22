import type { FullOrder } from '@wae/contract';

type Refund = FullOrder['refunds'][number];

/**
 * The refunds as staff made them: ones saved together have the same date. The
 * oldest first.
 */
export const groupRefunds = (refunds: Array<Refund>): Array<Array<Refund>> =>
   [...Map.groupBy(refunds, (refund) => refund.createdAt.getTime())]
      .sort(([a], [b]) => a - b)
      .map(([, group]) => group);
