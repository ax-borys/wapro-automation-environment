import { channelsTable } from '@wae/db/schemas';
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/valibot';
import type * as v from 'valibot';
import { idSchema } from './id';

export const channelSchema = createSelectSchema(channelsTable);
export const channelInputSchema = createInsertSchema(channelsTable, {
   id: idSchema,
});

export type Channel = v.InferOutput<typeof channelSchema>;
export type ChannelInput = v.InferInput<typeof channelInputSchema>;
