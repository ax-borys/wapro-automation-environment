import type { ChannelOrder, ImportFailure } from '@wae/types';
import { channelOrderSchema } from '@wae/types';
import * as v from 'valibot';

export type FailedOrder = Pick<ImportFailure, 'externalId' | 'reason'>;

export type ParsedOrders = {
   orders: Array<ChannelOrder>;
   failures: Array<FailedOrder>;
};

const identifiedSchema = v.object({ externalId: v.string() });

/**
 * Checks what an adapter returned, order by order, so that one wrong order
 * doesn't block the rest. Throws only when an order can't even be identified.
 */
export function parseChannelOrders(input: Array<unknown>): ParsedOrders {
   const orders: ParsedOrders['orders'] = [];
   const failures: ParsedOrders['failures'] = [];

   for (const value of input) {
      const result = v.safeParse(channelOrderSchema, value);

      if (result.success) {
         orders.push(result.output);
      } else {
         failures.push({
            externalId: v.parse(identifiedSchema, value).externalId,
            reason: result.issues
               .map((issue) =>
                  [v.getDotPath(issue), issue.message]
                     .filter(Boolean)
                     .join(': '),
               )
               .join('; '),
         });
      }
   }

   return { orders, failures };
}
