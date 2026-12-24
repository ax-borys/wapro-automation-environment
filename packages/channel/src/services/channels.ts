import type { Channel } from '@wae/contract';
import { channelSchema, idSchema } from '@wae/contract';
import type { Tx } from '@wae/db';
import { channelsTable } from '@wae/db';
import { newId } from '@wae/lib';
import type { SQL } from 'drizzle-orm';
import { and, eq, sql } from 'drizzle-orm';
import * as v from 'valibot';

export const saveChannelInputSchema = v.pick(channelSchema, [
   'type',
   'externalId',
   'name',
]);

type ChannelAccount = v.InferOutput<typeof saveChannelInputSchema>;

/** In `connectedAt`, `excluded` is the row that would have been added: now. */
async function upsertChannel(
   tx: Tx,
   { type, externalId, name }: ChannelAccount,
   connectedAt: SQL,
): Promise<Channel> {
   const [channel] = await tx
      .insert(channelsTable)
      .values({ id: newId(), type, externalId, name, connectedAt: new Date() })
      .onConflictDoUpdate({
         target: [channelsTable.type, channelsTable.externalId],
         set: { name, disabledAt: null, connectedAt },
      })
      .returning();

   return channel;
}

/**
 * The channel of a connected account: a new one, or its old one again. Every
 * sync calls it, so one that is on already doesn't count as connected again.
 */
export const saveChannel = (
   tx: Tx,
   account: ChannelAccount,
): Promise<Channel> =>
   upsertChannel(
      tx,
      account,
      sql`CASE WHEN ${channelsTable.disabledAt} IS NULL THEN ${channelsTable.connectedAt} ELSE excluded.connected_at END`,
   );

export const connectChannelInputSchema = saveChannelInputSchema;

/** The same, once the seller connected the account, also if it's on already. */
export const connectChannel = (
   tx: Tx,
   account: ChannelAccount,
): Promise<Channel> =>
   upsertChannel(tx, account, sql`excluded.connected_at`);

export const disableChannelInputSchema = v.pick(channelSchema, [
   'type',
   'externalId',
]);

/** Its account was disconnected. The channel stays: orders point to it. */
export async function disableChannel(
   tx: Tx,
   { type, externalId }: v.InferOutput<typeof disableChannelInputSchema>,
): Promise<void> {
   await tx
      .update(channelsTable)
      .set({ disabledAt: new Date() })
      .where(
         and(
            eq(channelsTable.type, type),
            eq(channelsTable.externalId, externalId),
         ),
      );
}

export const getChannels = (tx: Tx): Promise<Array<Channel>> =>
   tx.select().from(channelsTable).orderBy(channelsTable.name);

export const saveSyncCursorInputSchema = v.object({
   channelId: idSchema,
   syncCursor: v.string(),
});

/** Call it once every pulled order is saved or on the failures list. */
export async function saveSyncCursor(
   tx: Tx,
   {
      channelId,
      syncCursor,
   }: v.InferOutput<typeof saveSyncCursorInputSchema>,
): Promise<void> {
   await tx
      .update(channelsTable)
      .set({ syncCursor, lastSyncedAt: new Date() })
      .where(eq(channelsTable.id, channelId));
}
