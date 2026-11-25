import { deliveryInputSchema } from '@wae/types';
import * as v from 'valibot';

type DeliveryInput = v.InferOutput<typeof deliveryInputSchema>;

export type ComparableDelivery = Pick<
   DeliveryInput,
   'pointName' | 'pointId' | 'addressId' | 'pointDescription'
>;

export function compareDeliveries(
   delivery1: ComparableDelivery,
   delivery2: ComparableDelivery,
): boolean {
   for (const key of Object.keys(delivery1) as (keyof ComparableDelivery)[]) {
      if (delivery1[key] !== delivery2[key]) {
         return false;
      }
   }

   return true;
}
