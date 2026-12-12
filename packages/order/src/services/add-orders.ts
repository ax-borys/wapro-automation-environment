import * as v from 'valibot';
import type { PositionInput, Tx } from '@wae/types';
import {
   itemSchema,
   offerInputSchema,
   offerSchema,
   orderInputSchema,
   orderPositionInputSchema,
   orderSchema,
   positionInputSchema,
   positionSchema,
   productSchema,
} from '@wae/types';
import { ordersTable, positionsTable } from '@wae/db';
import { buildSrcExternalIdQueryCondition } from '@wae/kernel';
import { filterNewOrdersBySrcExternalId } from '../utils/filter-orders';
import { businessRuleViolation } from '@wae/error';

export const addOrderInputSchema = v.object({
   ...v.omit(orderInputSchema, ['createdAt', 'id', 'clientTag']).entries,
   preparedAt: v.optional(
      v.nullable(
         v.union([
            v.pipe(
               v.string(),
               v.isoTimestamp(),
               v.transform((v) => new Date(v)),
            ),
            v.pipe(v.date()),
         ]),
      ),
   ),
   fulfilledAt: v.optional(
      v.nullable(
         v.union([
            v.pipe(
               v.string(),
               v.isoTimestamp(),
               v.transform((v) => new Date(v)),
            ),
            v.pipe(v.date()),
         ]),
      ),
   ),
   positions: v.pipe(
      v.array(
         v.object({
            ...v.omit(positionInputSchema, [
               'clientTag',
               'receiptId',
               'offerId',
               'orderId',
            ]).entries,
            offer: v.pick(offerInputSchema, ['externalId', 'src']),
         }),
      ),
      v.nonEmpty(),
   ),
});

const offerWithItemsAndProductSchema = v.object({
   ...offerSchema.entries,
   items: v.array(
      v.object({
         ...itemSchema.entries,
         product: productSchema,
      }),
   ),
});

export const addOrderReturnSchema = v.object({
   ...orderSchema.entries,
   positions: v.pipe(
      v.array(
         v.object({
            ...positionSchema.entries,
            offer: offerWithItemsAndProductSchema,
         }),
      ),
      v.nonEmpty(),
   ),
   preparedAt: v.union([
      v.pipe(
         v.string(),
         v.isoTimestamp(),
         v.transform((v) => new Date(v)),
      ),
      v.pipe(v.date()),
   ]),
   createdAt: v.union([
      v.pipe(
         v.string(),
         v.isoTimestamp(),
         v.transform((v) => new Date(v)),
      ),
      v.pipe(v.date()),
   ]),
   fulfilledAt: v.nullable(
      v.union([
         v.pipe(
            v.string(),
            v.isoTimestamp(),
            v.transform((v) => new Date(v)),
         ),
         v.pipe(v.date()),
      ]),
   ),
});

type AddOrderInputSchema = v.InferOutput<typeof addOrderInputSchema>;
type AddOrderReturnInput = v.InferInput<typeof addOrderReturnSchema>;
type AddOrderReturnOutput = v.InferOutput<typeof addOrderReturnSchema>;

export async function addOrders(
   tx: Tx,
   input: Array<AddOrderInputSchema>,
): Promise<Array<AddOrderReturnOutput>> {
   const inputMap = new Map<
      string,
      Omit<AddOrderInputSchema, 'positions'> & {
         positions: Array<
            AddOrderInputSchema['positions'][number] & {
               clientTag: string;
            }
         >;
         clientTag: string;
      }
   >();

   input.forEach((e, i) =>
      inputMap.set(String(i), {
         ...e,
         clientTag: String(i),
         positions: e.positions.map((position) => ({
            ...position,
            clientTag: String(i),
         })),
      }),
   );

   const ordersInput = [...inputMap.values()].map((i) => ({
      ...i,
      preparedAt: i.preparedAt ?? new Date(),
   }));

   // Only the input's orders, matched by source and external id.
   const existingOrders = await tx.query.ordersTable.findMany({
      columns: { src: true, externalId: true },
      where: buildSrcExternalIdQueryCondition(ordersInput),
   });

   const nonExistingOrdersInput = filterNewOrdersBySrcExternalId(
      ordersInput,
      existingOrders,
   );

   if (!nonExistingOrdersInput.length) {
      return [];
   }

   const orders = await tx
      .insert(ordersTable)
      .values(nonExistingOrdersInput)
      .returning();

   console.log('Validation orders...');
   const validatedOrders = v.parse(v.array(orderSchema), orders);
   console.log('Validation completed.');

   const externalOffersIds = new Set(
      nonExistingOrdersInput.flatMap((i) =>
         i.positions.map((i) => i.offer.externalId),
      ),
   );

   const offers = await tx.query.offersTable.findMany({
      with: {
         items: {
            with: {
               product: true,
            },
         },
      },
      where: {
         externalId: {
            in: [...externalOffersIds],
         },
      },
   });

   // FIX: need to handle it by synchronizing offers automatically
   if (externalOffersIds.size > offers.length) {
      throw businessRuleViolation('Offers are not synchronized');
   }

   console.log('Building positions...');
   const positionsInput: Array<PositionInput> = nonExistingOrdersInput.flatMap(
      (order) =>
         order.positions.map((position): PositionInput => {
            const offer = v.parse(
               offerSchema,
               offers.find(
                  (o) =>
                     o.externalId === position.offer.externalId &&
                     o.src === position.offer.src,
               ),
            );

            return {
               orderId: v.parse(
                  orderSchema,
                  orders.find((o) => o.clientTag === order.clientTag),
               ).id,
               offerId: offer.id,
               ...position,
            };
         }),
   );

   console.log('Validatig positions input...');
   const validatedPositionsInput = v.parse(
      v.array(orderPositionInputSchema),
      positionsInput,
   );
   console.log('Validation completed');

   const positions = await tx
      .insert(positionsTable)
      .values(validatedPositionsInput)
      .returning();

   const completeOrders: Array<AddOrderReturnInput> = validatedOrders.map(
      (order): AddOrderReturnInput => ({
         ...order,
         positions: positions
            .filter((p) => p.orderId === order.id)
            .map((p) => ({
               ...p,
               offer: v.parse(
                  offerWithItemsAndProductSchema,
                  offers.find((offer) => offer.id === p.offerId),
               ),
            })),
      }),
   );

   const validatedCompleteOrders = v.parse(
      v.array(addOrderReturnSchema),
      completeOrders,
   );

   return validatedCompleteOrders;
}
