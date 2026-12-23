import { notSyncedSince } from '@wae/kernel';
import { format } from 'date-fns';
import type {
   OfferSales,
   Overview,
   Task,
   TaskKind,
} from '@/entities/overview';
import { isRunningOut, isSoldOut } from '@/entities/overview';
import { formatAge, plural } from '@/lib/format';

export type CheckId = 'sync' | 'sold-out' | 'running-out' | TaskKind;

/** What a problem is about, to list it. */
export type Subject =
   | { type: 'tasks'; tasks: Array<Task> }
   | { type: 'offers'; offers: Array<OfferSales> }
   | { type: 'channels' };

export type Check = {
   id: CheckId;
   /** 0 = it's fine. */
   count: number;
   /** The part worth knowing first. Empty when it's fine. */
   detail: string;
   subject: Subject;
};

/** The ones that wait longest first. */
export const oldestFirst = (tasks: Array<Task>): Array<Task> =>
   tasks.toSorted((a, b) => a.since.getTime() - b.since.getTime());

function checkSync({ channels, at }: Overview): Check {
   const late = channels.flatMap((channel) => {
      const since = notSyncedSince(channel, at);

      return since ? [`${channel.name}, since ${format(since, 'd MMM, HH:mm')}`] : [];
   });

   return {
      id: 'sync',
      count: late.length,
      detail: late.join('; '),
      subject: { type: 'channels' },
   };
}

function checkTasks({ tasks, at }: Overview, kind: TaskKind): Check {
   const own = oldestFirst(tasks.filter((task) => task.kind === kind));

   return {
      id: kind,
      count: own.length,
      detail: own.length ? `Oldest waits ${formatAge(own[0].since, at)}` : '',
      subject: { type: 'tasks', tasks: own },
   };
}

function checkSoldOut({ offers }: Overview): Check {
   const soldOut = offers.month.filter(isSoldOut);

   return {
      id: 'sold-out',
      count: soldOut.length,
      detail: soldOut[0]?.title ?? '',
      subject: { type: 'offers', offers: soldOut },
   };
}

function checkRunningOut({ offers }: Overview): Check {
   const low = offers.month.filter(isRunningOut);
   const days = Math.min(...low.map(({ daysLeft }) => daysLeft ?? Infinity));

   return {
      id: 'running-out',
      count: low.length,
      detail: low.length ? `First one in ${plural(Math.max(1, days), 'day')}` : '',
      subject: { type: 'offers', offers: low },
   };
}

/** Always the same nine in the same order, so each keeps its place. */
export const checksOf = (overview: Overview): Array<Check> => [
   checkSync(overview),
   checkTasks(overview, 'failure'),
   checkTasks(overview, 'unlinked'),
   checkSoldOut(overview),
   checkRunningOut(overview),
   checkTasks(overview, 'refund'),
   checkTasks(overview, 'receipt'),
   checkTasks(overview, 'invoice'),
   checkTasks(overview, 'send'),
];
