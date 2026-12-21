import { channelsTable } from '@wae/db';
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/valibot';
import type * as v from 'valibot';

export const channelSchema = createSelectSchema(channelsTable);
export const channelInputSchema = createInsertSchema(channelsTable);

export type Channel = v.InferOutput<typeof channelSchema>;
export type ChannelInput = v.InferInput<typeof channelInputSchema>;
