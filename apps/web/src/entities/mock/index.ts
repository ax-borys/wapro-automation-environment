import type { InferRequestType } from 'hono/client';
import * as v from 'valibot';
import { ask } from '@/lib/ask';
import { client } from '@/lib/client';

const mockOrderSchema = v.object({
   externalId: v.string(),
   buyer: v.string(),
   status: v.string(),
   fulfillmentStatus: v.string(),
   items: v.array(v.object({ title: v.string(), quantity: v.number() })),
   parcels: v.array(v.string()),
   isBroken: v.boolean(),
   updatedAt: v.date(),
});

export type MockOrder = v.InferOutput<typeof mockOrderSchema>;

type ChangeInput = InferRequestType<
   typeof client.mock.orders.change.$post
>['json'];

export type MockChange = ChangeInput['change'];

/** Which services are made up, so that nothing real is touched. */
export const fetchMocked = () =>
   ask(
      client.mock.$get(),
      v.object({ allegro: v.boolean(), wapro: v.boolean() }),
   );

export const fetchMockOrders = () =>
   ask(client.mock.orders.$get(), v.array(mockOrderSchema));

export const addMockOrder = () =>
   ask(client.mock.orders.$post(), mockOrderSchema);

export const changeMockOrder = (json: ChangeInput) =>
   ask(client.mock.orders.change.$post({ json }), mockOrderSchema);

export const linkEverything = () =>
   ask(
      client.mock['link-everything'].$post(),
      v.object({ linked: v.number() }),
   );
