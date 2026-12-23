import type { FullOrder } from '@wae/contract';
import { fullOrderSchema, idSchema } from '@wae/contract';
import type { Tx } from '@wae/db';
import {
   CHANNEL_FULFILLMENT_STATUSES,
   RECORDED_STATUSES,
   ordersTable,
   positionsTable,
} from '@wae/db';
import { isRefundNeeded } from '@wae/kernel';
import { and, eq, inArray, sql } from 'drizzle-orm';
import * as v from 'valibot';
import { fullOrderRelations } from '../utils/full-order';

type OrdersFilter = NonNullable<
   Parameters<Tx['query']['ordersTable']['findMany']>[0]
>['where'];

const findOrders = async (
   tx: Tx,
   where: OrdersFilter,
): Promise<Array<FullOrder>> =>
   v.parse(
      v.array(fullOrderSchema),
      await tx.query.ordersTable.findMany({ with: fullOrderRelations, where }),
   );

export const getOrdersInputSchema = v.array(idSchema);

export const getOrders = (tx: Tx, ids: Array<string>) =>
   findOrders(tx, { id: { in: ids } });

const dateSchema = v.pipe(
   v.string(),
   v.isoTimestamp(),
   v.transform((value) => new Date(value)),
);

/** The shipping statuses of an order with items that have no parcel. */
const UNSENT_STATUSES = [
   ...CHANNEL_FULFILLMENT_STATUSES,
   'PARTIALLY_SHIPPED',
] as const;

export const getWorklistInputSchema = v.object({
   /** Usually the start of today. */
   finishedSince: dateSchema,
});

/**
 * Orders staff aren't done with: ones waiting for a receipt or an invoice, and
 * recorded ones with items to send. The last ones only while they're tracked,
 * which leaves out orders from the old database and ones staff stopped
 * following. Plus the ones recorded or cancelled since the given moment: staff
 * see what they did, and can undo it.
 */
export const getWorklist = (
   tx: Tx,
   { finishedSince }: v.InferOutput<typeof getWorklistInputSchema>,
) =>
   findOrders(tx, {
      OR: [
         { status: 'PENDING' },
         { recordedAt: { gte: finishedSince } },
         { cancelledAt: { gte: finishedSince } },
         {
            status: { in: [...RECORDED_STATUSES] },
            fulfillment: { status: { in: [...UNSENT_STATUSES] } },
            trackedOrder: {
               OR: [{ until: { isNull: true } }, { until: { gt: new Date() } }],
            },
         },
      ],
   });

export const getFinishedOrdersInputSchema = v.object({
   from: v.optional(dateSchema),
   to: v.optional(dateSchema),
});

/** Orders recorded or cancelled within the dates. */
export function getFinishedOrders(
   tx: Tx,
   { from, to }: v.InferOutput<typeof getFinishedOrdersInputSchema>,
) {
   const during = { gte: from ?? new Date(0), ...(to && { lte: to }) };

   return findOrders(tx, {
      OR: [{ recordedAt: during }, { cancelledAt: during }],
   });
}

/** Orders whose refund staff have to confirm, whenever they were recorded. */
export async function getOrdersToRefund(tx: Tx): Promise<Array<FullOrder>> {
   const p = positionsTable;
   const rows = await tx
      .selectDistinct({ id: ordersTable.id })
      .from(ordersTable)
      .innerJoin(p, eq(p.orderId, ordersTable.id))
      .where(
         and(
            inArray(ordersTable.status, ['RECORDED', 'PARTIALLY_REFUNDED']),
            // A coarse filter: isRefundNeeded() decides.
            sql`${p.sourceQuantity} < ${p.quantity}`,
         ),
      );
   const orders = await getOrders(
      tx,
      rows.map(({ id }) => id),
   );

   return orders.filter((order) => isRefundNeeded(order));
}
