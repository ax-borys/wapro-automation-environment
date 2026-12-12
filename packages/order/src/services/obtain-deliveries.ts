import { deliveriesTable } from '@wae/db';
import { compareDelivery, createObtainEntities } from '@wae/kernel';
import type { Tx } from '@wae/types';
import { deliveryInputSchema, deliverySchema } from '@wae/types';
import { eq } from 'drizzle-orm';
import * as v from 'valibot';

export const obtainDeliveryInputSchema = v.omit(deliveryInputSchema, ['id']);
export const obtainDeliveryReturnSchema = deliverySchema;

type ObtainDeliveryOutput = v.InferOutput<typeof obtainDeliveryInputSchema>;
type ObtainDeliveryReturnOutput = v.InferOutput<
   typeof obtainDeliveryReturnSchema
>;

export const obtainDeliveries: (
   tx: Tx,
   deliveriesInput: Array<ObtainDeliveryOutput>,
) => Promise<Array<ObtainDeliveryReturnOutput>> = createObtainEntities({
   table: deliveriesTable,
   equal: (table, delivery) => [eq(table.addressId, delivery.addressId)],
   schema: obtainDeliveryInputSchema,
   returnSchema: obtainDeliveryReturnSchema,
   compare: compareDelivery,
   transform: (delivery, deliveryInput) => ({
      ...delivery,
      clientTag: deliveryInput.clientTag || null,
   }),
});
