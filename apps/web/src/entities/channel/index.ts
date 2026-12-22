import type { InferRequestType } from 'hono/client';
import {
   channelSchema,
   deliveryMethodSchema,
   productSchema,
} from '@wae/contract';
import * as v from 'valibot';
import { ask } from '@/lib/ask';
import { client } from '@/lib/client';

const mappedDeliveryMethodSchema = v.object({
   ...deliveryMethodSchema.entries,
   channel: v.pick(channelSchema, ['name']),
   product: v.nullable(productSchema),
});

export type DeliveryMethodModel = v.InferOutput<
   typeof mappedDeliveryMethodSchema
>;

type WindowsInput = InferRequestType<
   typeof client.channel.windows.$put
>['json'];

export const fetchChannels = () =>
   ask(client.channel.$get(), v.array(channelSchema));

export const changeChannelWindows = (json: WindowsInput) =>
   ask(client.channel.windows.$put({ json }), channelSchema);

const deliveryMethods = client.channel['delivery-methods'];

export const fetchDeliveryMethods = () =>
   ask(deliveryMethods.$get(), v.array(mappedDeliveryMethodSchema));

/** productId null = remove the product. */
export const mapDeliveryMethod = (json: {
   deliveryMethodId: string;
   productId: string | null;
}) => ask(deliveryMethods.$put({ json }), mappedDeliveryMethodSchema);
