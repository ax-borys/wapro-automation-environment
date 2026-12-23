// What staff have to know about, sorted into three questions. Every bento
// shows this list in its own way, so none of them can forget a problem.
import type { Icon } from '@phosphor-icons/react';
import {
   ArchiveIcon,
   CloudWarningIcon,
   HourglassLowIcon,
} from '@phosphor-icons/react';
import type { HomeData } from './demo-home';
import { groupsOf } from './demo-home';
import { age, kindMeta, lateOf, moment, plural } from './shared';

/** Wrong = broken, missing = blocks something, todo = usual work. */
export const TONES = ['wrong', 'missing', 'todo'] as const;

export type Tone = (typeof TONES)[number];

export type Signal = {
   id: string;
   tone: Tone;
   count: number;
   /** Reads on after the count: "2 refunds to confirm". */
   label: string;
   /** Fits a narrow tile. */
   short: string;
   detail: string;
   action: string;
   href: string;
   icon: Icon;
};

const TONE_OF_KIND = {
   failure: 'wrong',
   unlinked: 'missing',
   refund: 'todo',
   receipt: 'todo',
   invoice: 'todo',
   send: 'todo',
} as const;

/** Fewer days of stock than this, and it's time to order. */
const LOW_DAYS = 5;

export function signalsOf(data: HomeData): Array<Signal> {
   const late = lateOf(data);
   const soldOut = data.offers.filter(({ stock }) => stock === 0);
   const low = data.offers.filter(
      ({ stock, daysLeft }) =>
         stock > 0 && daysLeft !== null && daysLeft < LOW_DAYS,
   );
   const offers = {
      tone: 'missing',
      action: 'See offers',
      href: '/integrations/allegro/offers',
   } as const;

   return [
      ...(late
         ? [
              {
                 id: 'sync',
                 tone: 'wrong',
                 count: 1,
                 label: 'shop stopped syncing',
                 short: 'Not syncing',
                 detail: `${late.name}, since ${moment(late.syncedAt)}`,
                 action: 'Check the account',
                 href: '/integrations/allegro/configuration',
                 icon: CloudWarningIcon,
              } as const,
           ]
         : []),
      ...groupsOf(data).map(({ kind, tasks, oldest }) => {
         const { one, many, name, action, href, icon } = kindMeta[kind];

         return {
            id: kind,
            tone: TONE_OF_KIND[kind],
            count: tasks.length,
            label: tasks.length === 1 ? one : many,
            short: name,
            detail: `Oldest waits ${age(oldest)}`,
            action,
            href,
            icon,
         };
      }),
      ...(soldOut.length
         ? [
              {
                 ...offers,
                 id: 'sold-out',
                 count: soldOut.length,
                 label:
                    soldOut.length === 1
                       ? 'best seller out of stock'
                       : 'best sellers out of stock',
                 short: 'Out of stock',
                 detail: soldOut[0].title,
                 icon: ArchiveIcon,
              },
           ]
         : []),
      ...(low.length
         ? [
              {
                 ...offers,
                 id: 'low',
                 count: low.length,
                 label:
                    low.length === 1
                       ? 'best seller running out'
                       : 'best sellers running out',
                 short: 'Running out',
                 detail: `First one in ${plural(
                    Math.max(1, Math.min(...low.map((o) => o.daysLeft ?? 0))),
                    'day',
                 )}`,
                 icon: HourglassLowIcon,
              },
           ]
         : []),
   ];
}

type ToneMeta = {
   name: string;
   /** When there's nothing of it. */
   clear: string;
   /** A small tinted square behind an icon. */
   tint: string;
   dot: string;
   /** A whole tile in the tone's colour, with its quieter text. */
   solid: string;
   quiet: string;
};

export const toneMeta: Record<Tone, ToneMeta> = {
   wrong: {
      name: 'Wrong',
      clear: 'Everything works',
      tint: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
      dot: 'bg-red-600 dark:bg-red-500',
      solid: 'bg-red-600 text-white',
      quiet: 'text-red-50',
   },
   missing: {
      name: 'Missing',
      clear: 'Nothing is missing',
      tint: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
      dot: 'bg-amber-500 dark:bg-amber-400',
      solid: 'bg-amber-300 text-amber-950',
      quiet: 'text-amber-900',
   },
   todo: {
      name: 'To do',
      clear: 'Nothing to do',
      tint: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
      dot: 'bg-blue-600 dark:bg-blue-500',
      solid: 'bg-blue-600 text-white',
      quiet: 'text-blue-50',
   },
};

/** How a tone looks when there's nothing of it. */
export const clearTint =
   'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300';
export const clearSolid = 'bg-green-700 text-white';

export const withTone = (signals: Array<Signal>, tone: Tone) =>
   signals.filter((signal) => signal.tone === tone);

export const totalOfSignals = (signals: Array<Signal>) =>
   signals.reduce((total, { count }) => total + count, 0);
