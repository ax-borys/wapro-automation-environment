import { createShallowCompareEntity } from '@wae/kernel';
import { deliveryInputSchema } from '@wae/types';
import * as v from 'valibot';

type DeliveryInput = v.InferOutput<typeof deliveryInputSchema>;

export type ComparableDelivery = Pick<
   DeliveryInput,
   'pointName' | 'pointId' | 'addressId' | 'pointDescription'
>;

export const compareDeliveries = createShallowCompareEntity<ComparableDelivery>(
   ['addressId', 'pointDescription', 'pointId', 'pointName'],
);
