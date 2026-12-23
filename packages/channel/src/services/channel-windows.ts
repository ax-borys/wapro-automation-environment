import type { Channel } from '@wae/contract';
import { idSchema } from '@wae/contract';
import type { Tx } from '@wae/db';
import { channelsTable } from '@wae/db';
import { invalidReference } from '@wae/error';
import { windowInputSchema } from '@wae/kernel';
import { eq } from 'drizzle-orm';
import * as v from 'valibot';

export const changeChannelWindowsInputSchema = v.object({
   channelId: idSchema,
   cancellationWindow: windowInputSchema,
   retryWindow: windowInputSchema,
   shippingWindow: windowInputSchema,
});

/**
 * Applies to tracked orders as they change next, and at once to failed imports
 * without a window of their own.
 */
export async function changeChannelWindows(
   tx: Tx,
   {
      channelId,
      ...windows
   }: v.InferOutput<typeof changeChannelWindowsInputSchema>,
): Promise<Channel> {
   const [channel] = await tx
      .update(channelsTable)
      .set(windows)
      .where(eq(channelsTable.id, channelId))
      .returning();

   if (!channel) {
      throw invalidReference(`There is no channel with such id: #${channelId}`);
   }

   return channel;
}
