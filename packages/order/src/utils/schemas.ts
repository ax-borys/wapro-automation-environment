import { idSchema } from '@wae/contract';
import * as v from 'valibot';

/** The input of services that act on one order. */
export const orderIdInputSchema = v.object({ orderId: idSchema });

export type OrderIdInput = v.InferOutput<typeof orderIdInputSchema>;
