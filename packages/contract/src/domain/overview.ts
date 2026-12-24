import * as v from 'valibot';
import { analyticsSchema } from './analytics';
import { channelSchema } from './channel';
import { countSchema } from './count';

/** Work that waits for staff, by what they do about it. */
export const TASK_KINDS = [
   /** The order couldn't be saved. */
   'failure',
   /** An offer or a paid delivery has no WAPRO product. */
   'unlinked',
   'refund',
   'receipt',
   'invoice',
   /** Recorded, but some items have no parcel. */
   'send',
] as const;

export const taskSchema = v.object({
   /** The order's id, or the failure's. Unique together with `kind`. */
   id: v.string(),
   kind: v.picklist(TASK_KINDS),
   /** null = a failed order that isn't in WAE. */
   orderId: v.nullable(v.string()),
   /** The buyer's full name, else the company's. null = none known. */
   buyer: v.nullable(v.string()),
   /** What it's about: the page words it. Empty for a failure. */
   items: v.array(v.object({ title: v.string(), quantity: countSchema })),
   /** Why the order failed. null for every other kind. */
   reason: v.nullable(v.string()),
   waitingSinceAt: v.date(),
});

/** The answer of GET /overview. */
export const overviewSchema = v.object({
   ...analyticsSchema.entries,
   /** The moment every number is for. */
   calculatedAt: v.date(),
   channels: v.array(
      v.pick(channelSchema, [
         'id',
         'name',
         'lastSyncedAt',
         'createdAt',
         'disabledAt',
      ]),
   ),
   /** The longest waiting first. */
   tasks: v.array(taskSchema),
});

export type Task = v.InferOutput<typeof taskSchema>;
export type TaskKind = Task['kind'];
export type Overview = v.InferOutput<typeof overviewSchema>;
