import type { Channel } from '@wae/contract';
import { idSchema } from '@wae/contract';
import type { Tx } from '@wae/db';
import { channelsTable } from '@wae/db';
import { invalidReference } from '@wae/error';
import { isDuration, toSeconds } from '@wae/lib';
import { eq } from 'drizzle-orm';
import * as v from 'valibot';

/** Staff write '1d', '12h' or '30m'; the table has seconds. */
const windowSchema = v.pipe(
   v.string(),
   v.trim(),
   v.check(isDuration, 'Write a duration like 30m, 12h or 3d.'),
   v.transform((value) => (isDuration(value) ? toSeconds(value) : 0)),
);

export const changeChannelWindowsInputSchema = v.object({
   channelId: idSchema,
   cancellationWindow: windowSchema,
   retryWindow: windowSchema,
   shippingWindow: windowSchema,
});

/** Applies to orders as they change next; tracked rows keep their end. */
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
