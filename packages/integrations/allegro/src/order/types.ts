import type * as v from 'valibot';
import type {
   orderShipmentsSchema,
   ordersPageSchema,
   rawOrderSchema,
} from './schema';

export type RawOrder = v.InferOutput<typeof rawOrderSchema>;

/** An order as Allegro sent it, not checked yet. */
export type UncheckedOrder = v.InferOutput<
   typeof ordersPageSchema
>['checkoutForms'][number];

export type RawShipment = v.InferOutput<
   typeof orderShipmentsSchema
>['shipments'][number];
