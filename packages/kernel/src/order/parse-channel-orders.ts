import type { ParsedOrders } from '@wae/contract';
import { channelOrderSchema, recordedChannelOrderSchema } from '@wae/contract';
import * as v from 'valibot';

/** What is wrong, in one line, for import_failures. */
export const describeIssues = (
   issues: ReadonlyArray<v.BaseIssue<unknown>>,
): string =>
   issues
      .map((issue) => {
         const path = issue.path?.map((item) => String(item.key)).join('.');

         return path ? `${path}: ${issue.message}` : issue.message;
      })
      .join('; ');

/** What a failure needs: tracked_orders fetches it again by its date. */
const identifiedSchema = v.object({
   externalId: v.string(),
   sourceUpdatedAt: v.date(),
   cancelledAt: v.nullish(v.date(), null),
   fulfillmentStatus: v.optional(v.unknown()),
});

/**
 * Checks what an adapter read, order by order, so that one wrong order doesn't
 * block the rest. Orders in `recorded` get the lighter check of
 * recordedChannelOrderSchema. Throws only when an order can't even be
 * identified by its id and date.
 */
export function parseChannelOrders(
   input: Array<unknown>,
   recorded: ReadonlySet<string> = new Set(),
): ParsedOrders {
   const orders: ParsedOrders['orders'] = [];
   const recordedOrders: ParsedOrders['recordedOrders'] = [];
   const failures: ParsedOrders['failures'] = [];

   for (const value of input) {
      const { externalId, sourceUpdatedAt, cancelledAt, fulfillmentStatus } =
         v.parse(identifiedSchema, value);
      let issues: ReadonlyArray<v.BaseIssue<unknown>>;

      if (recorded.has(externalId)) {
         const result = v.safeParse(recordedChannelOrderSchema, value);

         if (result.success) {
            recordedOrders.push(result.output);
            continue;
         }
         issues = result.issues;
      } else {
         const result = v.safeParse(channelOrderSchema, value);

         if (result.success) {
            orders.push(result.output);
            continue;
         }
         issues = result.issues;
      }

      failures.push({
         externalId,
         sourceUpdatedAt,
         cancelled: cancelledAt !== null || fulfillmentStatus === 'CANCELLED',
         reason: describeIssues(issues),
      });
   }

   return { orders, recordedOrders, failures };
}
