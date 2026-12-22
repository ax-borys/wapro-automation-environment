import type { FullOrder } from '@wae/contract';
import { db } from '@wae/db';
import {
   fulfillmentPushOf,
   savePushedFulfillment,
   savePushedFulfillmentInputSchema,
} from '@wae/order';
import * as v from 'valibot';
import type { ConnectedChannel } from './accounts';
import { connectedChannels } from './accounts';

async function pushOrder({ adapter }: ConnectedChannel, orderId: string) {
   const pushed = await adapter.pushFulfillment(
      await db.transaction((tx) => fulfillmentPushOf(tx, { orderId })),
   );
   const input = v.parse(savePushedFulfillmentInputSchema, {
      orderId,
      ...pushed,
   });

   await db.transaction((tx) => savePushedFulfillment(tx, input));
}

/**
 * Tells the orders' channels what staff changed. Call it after the change is
 * saved: WAE keeps the change whether or not the channel accepts it, so a
 * problem is only logged. An account that was disconnected is skipped.
 */
export async function pushShipping(orders: Array<FullOrder>): Promise<void> {
   const channels = new Map(
      (await connectedChannels()).map((c) => [c.channel.id, c]),
   );

   for (const order of orders) {
      const connected = channels.get(order.channelId);

      try {
         if (connected) {
            await pushOrder(connected, order.id);
         }
      } catch (error) {
         console.error(`Order ${order.externalId} wasn't pushed:`, error);
      }
   }
}
