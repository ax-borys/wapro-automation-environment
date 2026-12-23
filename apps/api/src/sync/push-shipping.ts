import type { FullOrder } from '@wae/contract';
import { db } from '@wae/db';
import {
   ordersToPush,
   savePushedOrders,
   savePushedOrdersInputSchema,
} from '@wae/order';
import * as v from 'valibot';
import type { ConnectedChannel } from './accounts';
import { connectedChannels } from './accounts';
import { oneAtATime } from './one-at-a-time';

async function push({ channel, adapter }: ConnectedChannel): Promise<void> {
   const sent = await db.transaction((tx) =>
      ordersToPush(tx, { channelId: channel.id }),
   );

   if (!sent.length) {
      return;
   }

   const answer = await adapter.pushFulfillment({
      orders: sent.map((order) => order.push),
   });
   const input = v.parse(savePushedOrdersInputSchema, { ...answer, sent });

   await db.transaction((tx) => savePushedOrders(tx, input));

   for (const { externalId, reason, retryable } of input.failures) {
      console.error(
         `Order ${externalId} wasn't pushed` +
            `${retryable ? ', trying again later' : ''}: ${reason}`,
      );
   }
}

/**
 * Tells the channel what staff changed since it was last told. Never fails:
 * WAE keeps the changes either way, and what wasn't sent is tried again by the
 * next sync. Run it with oneAtATime().
 */
export async function pushShipping(connected: ConnectedChannel): Promise<void> {
   try {
      await push(connected);
   } catch (error) {
      console.error(`Pushing to ${connected.channel.name} failed:`, error);
   }
}

const running = new Set<Promise<void>>();

async function pushChannels(ids: ReadonlySet<string>): Promise<void> {
   const channels = await connectedChannels();

   await Promise.all(
      channels.flatMap((connected) =>
         ids.has(connected.channel.id)
            ? [oneAtATime(connected.channel.id, () => pushShipping(connected))]
            : [],
      ),
   );
}

/**
 * Pushes the changed orders without making staff wait for the channel. An
 * account that was disconnected gets its changes once it's connected again.
 */
export function pushInBackground(orders: Array<FullOrder>): void {
   const ids = new Set(
      orders.flatMap((order) =>
         order.fulfillment?.pushNeededAt ? [order.channelId] : [],
      ),
   );

   if (!ids.size) {
      return;
   }

   const run = pushChannels(ids)
      .catch((error: unknown) => {
         console.error('Pushing failed:', error);
      })
      .finally(() => running.delete(run));

   running.add(run);
}

/** For tests: resolves once nothing is being pushed. */
export async function pushesDone(): Promise<void> {
   await Promise.all(running);
}
