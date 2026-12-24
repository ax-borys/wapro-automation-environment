import type {
   Channel,
   OfferStock,
   Overview,
   Task,
   TaskKind,
} from '@wae/contract';
import { isStockOld, notSyncedSince } from '@wae/kernel';
import { connectedChannels } from '@/entities/channel';
import { formatAge, formatMoment, plural } from '@/lib/format';

export type CheckId = 'sync' | 'sold-out' | 'running-out' | TaskKind;

/** What a problem is about, to list it. */
export type Subject =
   | { type: 'tasks'; tasks: Array<Task> }
   | { type: 'offers'; offers: Array<OfferStock> }
   | { type: 'channels' };

export type Problem = {
   id: CheckId;
   state: 'problem';
   count: number;
   /** The part worth knowing first. */
   detail: string;
   subject: Subject;
};

export type Check =
   | Problem
   /**
    * unknown = nothing was found, but the data is too old to say it's fine.
    * not-connected = there's no shop to sync.
    */
   | { id: CheckId; state: 'loading' | 'fine' | 'unknown' | 'not-connected' };

/** What the checks look at. null = not loaded yet. */
export type Facts = {
   channels: Array<Channel> | null;
   /** What waits longest first. */
   tasks: Array<Task> | null;
   stock: Pick<Overview, 'lowStock' | 'stockSyncedAt'> | null;
   now: Date;
};

const problemOf = (
   id: CheckId,
   count: number,
   detail: string,
   subject: Subject,
): Problem => ({ id, state: 'problem', count, detail, subject });

function checkSync({ channels, now }: Facts): Check {
   if (!channels) {
      return { id: 'sync', state: 'loading' };
   }

   if (!connectedChannels(channels).length) {
      return { id: 'sync', state: 'not-connected' };
   }

   const late = channels.flatMap((channel) => {
      const since = notSyncedSince(channel, now);

      return since ? [`${channel.name}, since ${formatMoment(since)}`] : [];
   });

   return late.length
      ? problemOf('sync', late.length, late.join('; '), { type: 'channels' })
      : { id: 'sync', state: 'fine' };
}

function checkTasks({ tasks, now }: Facts, kind: TaskKind): Check {
   if (!tasks) {
      return { id: kind, state: 'loading' };
   }

   const own = tasks.filter((task) => task.kind === kind);

   return own.length
      ? problemOf(
           kind,
           own.length,
           `Oldest waits ${formatAge(own[0].waitingSinceAt, now)}`,
           { type: 'tasks', tasks: own },
        )
      : { id: kind, state: 'fine' };
}

function checkStock(
   { stock, now }: Facts,
   id: 'sold-out' | 'running-out',
): Check {
   if (!stock) {
      return { id, state: 'loading' };
   }

   const isSoldOut = id === 'sold-out';
   const offers = stock.lowStock.filter(
      (offer) => (offer.stock === 0) === isSoldOut,
   );

   if (!offers.length) {
      return {
         id,
         state: isStockOld(stock.stockSyncedAt, now) ? 'unknown' : 'fine',
      };
   }

   const days = Math.min(...offers.map(({ daysLeft }) => daysLeft ?? Infinity));

   return problemOf(
      id,
      offers.length,
      isSoldOut
         ? offers[0].title
         : `First one in ${plural(Math.max(1, days), 'day')}`,
      { type: 'offers', offers },
   );
}

/** Always the same nine in the same order, so each keeps its place. */
export const checksOf = (facts: Facts): Array<Check> => [
   checkSync(facts),
   checkTasks(facts, 'failure'),
   checkTasks(facts, 'unlinked'),
   checkStock(facts, 'sold-out'),
   checkStock(facts, 'running-out'),
   checkTasks(facts, 'refund'),
   checkTasks(facts, 'receipt'),
   checkTasks(facts, 'invoice'),
   checkTasks(facts, 'send'),
];
