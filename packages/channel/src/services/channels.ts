import type { Channel } from '@wae/contract';
import { channelSchema, idSchema } from '@wae/contract';
import type { Tx } from '@wae/db';
import { channelsTable } from '@wae/db';
import { newId } from '@wae/lib';
import { and, eq } from 'drizzle-orm';
import * as v from 'valibot';

export const saveChannelInputSchema = v.pick(channelSchema, [
   'type',
   'externalId',
   'name',
]);

type ChannelAccount = v.InferOutput<typeof saveChannelInputSchema>;

/** The channel of a connected account: a new one, or its old one again. */
export async function saveChannel(
   tx: Tx,
   { type, externalId, name }: ChannelAccount,
): Promise<Channel> {
   const [channel] = await tx
      .insert(channelsTable)
      .values({ id: newId(), type, externalId, name })
      .onConflictDoUpdate({
         target: [channelsTable.type, channelsTable.externalId],
         set: { name, disabledAt: null },
      })
      .returning();

   return channel;
}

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
