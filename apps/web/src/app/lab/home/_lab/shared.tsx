'use client';

import type { Icon } from '@phosphor-icons/react';
import {
   ArrowDownRightIcon,
   ArrowRightIcon,
   ArrowUpRightIcon,
   ArrowsClockwiseIcon,
   CloudWarningIcon,
   HandCoinsIcon,
   InvoiceIcon,
   LinkBreakIcon,
   PackageIcon,
   ReceiptIcon,
   WarningCircleIcon,
} from '@phosphor-icons/react';
import { formatGrosze } from '@wae/lib';
import { format, isSameDay, subDays } from 'date-fns';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { HomeData, TaskGroup, TaskKind } from './demo-home';
import { NOW } from './demo-home';

/* ---------- Words and numbers ---------- */

export const money = formatGrosze;

/** Without grosze, for headlines and axes. */
export const roughMoney = (grosze: number) =>
   formatGrosze(Math.round(grosze / 100) * 100).replace(',00', '');

export const plural = (count: number, one: string, many = `${one}s`) =>
   `${count} ${count === 1 ? one : many}`;

/** "12 min", "3 h", "2 days" since a moment. */
export function age(since: Date): string {
   const minutes = Math.round((NOW.getTime() - since.getTime()) / 60_000);

   if (minutes < 60) {
      return `${minutes} min`;
   }

   return minutes < 24 * 60
      ? `${Math.floor(minutes / 60)} h`
      : plural(Math.floor(minutes / (24 * 60)), 'day');
}

/** "14:20", "yesterday 14:20" or "19 Dec, 14:20". */
export function moment(date: Date): string {
   if (isSameDay(date, NOW)) {
      return format(date, 'HH:mm');
   }

   return isSameDay(date, subDays(NOW, 1))
      ? `yesterday ${format(date, 'HH:mm')}`
      : format(date, 'd MMM, HH:mm');
}

/* ---------- What each kind of work is called, and where it's done ---------- */

type KindMeta = {
   /** After a count: "3 refunds to confirm". */
   one: string;
   many: string;
   /** A short name for tabs and columns. */
   name: string;
   action: string;
   why: string;
   href: string;
   icon: Icon;
   /** Colours the icon only: the text next to it says the same. */
   ink: string;
   tint: string;
};

const red = {
   ink: 'text-destructive',
   tint: 'bg-destructive/10 text-destructive',
};
const amber = {
   ink: 'text-amber-600 dark:text-amber-400',
   tint: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
};
const blue = {
   ink: 'text-blue-600 dark:text-blue-400',
   tint: 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
};

export const kindMeta: Record<TaskKind, KindMeta> = {
   failure: {
      one: 'order couldn’t be saved',
      many: 'orders couldn’t be saved',
      name: 'Not saved',
      action: 'Check unsaved orders',
      why: 'Automata couldn’t read what Allegro sent, so nobody can record or send this yet.',
      href: '/orders/attention',
      icon: WarningCircleIcon,
      ...red,
   },
   refund: {
      one: 'refund to confirm',
      many: 'refunds to confirm',
      name: 'Refunds',
      action: 'Confirm refunds',
      why: 'The buyer cancelled items after the receipt. Check that they got the money back.',
      href: '/orders/attention',
      icon: HandCoinsIcon,
      ...amber,
   },
   unlinked: {
      one: 'order missing a product link',
      many: 'orders missing a product link',
      name: 'Not linked',
      action: 'Link products',
      why: 'An offer or delivery has no WAPRO product, so the receipt can’t be made.',
      href: '/integrations/allegro/offers',
      icon: LinkBreakIcon,
      ...amber,
   },
   receipt: {
      one: 'receipt to record',
      many: 'receipts to record',
      name: 'Receipts',
      action: 'Record receipts',
      why: 'These orders only need their fiscal number.',
      href: '/orders/pending',
      icon: ReceiptIcon,
      ...blue,
   },
   invoice: {
      one: 'invoice to enter',
      many: 'invoices to enter',
      name: 'Invoices',
      action: 'Enter invoices',
      why: 'Make the invoice in WAPRO, then enter its number.',
      href: '/orders/pending',
      icon: InvoiceIcon,
      ...blue,
   },
   send: {
      one: 'order to send',
      many: 'orders to send',
      name: 'To send',
      action: 'See orders to send',
      why: 'The document is recorded, but some items have no parcel yet.',
      href: '/orders/pending',
      icon: PackageIcon,
      ink: 'text-foreground',
      tint: 'bg-muted text-foreground',
   },
};

export const countOf = ({ kind, tasks }: Pick<TaskGroup, 'kind' | 'tasks'>) =>
   plural(tasks.length, kindMeta[kind].one, kindMeta[kind].many);

/* ---------- Small parts the variations share ---------- */

export function KindIcon({
   kind,
   className,
}: {
   kind: TaskKind;
   className?: string;
}) {
   const { icon: Sign, ink } = kindMeta[kind];

   return (
      <Sign aria-hidden className={cn('size-4 shrink-0', ink, className)} />
   );
}

/** An order's number as staff know it from the other pages. */
export const OrderNumber = ({ id }: { id: string }) => (
   <span className="font-mono text-xs text-muted-foreground">#{id}</span>
);

/** The change since an earlier period. More is better for all of them. */
export function Change({
   now,
   before,
   since,
   className,
}: {
   now: number;
   before: number;
   since: string;
   className?: string;
}) {
   const percent = Math.round(((now - before) / before) * 100);
   const isUp = percent >= 0;
   const Arrow = isUp ? ArrowUpRightIcon : ArrowDownRightIcon;

   return (
      <span
         className={cn(
            'inline-flex items-center gap-1 text-sm text-muted-foreground',
            className,
         )}
      >
         <span
            className={cn(
               'inline-flex items-center gap-0.5 font-medium',
               isUp
                  ? 'text-green-700 dark:text-green-400'
                  : 'text-red-700 dark:text-red-400',
            )}
         >
            <Arrow aria-hidden className="size-3.5" />
            {Math.abs(percent)}%
         </span>
         {isUp ? 'more' : 'less'} than {since}
      </span>
   );
}

export const lateOf = ({ channels }: HomeData) => channels.find((c) => c.isLate);

/** One quiet line. Nothing while syncing fails: LateAlert says that. */
export function SyncLine({
   data,
   className,
}: {
   data: HomeData;
   className?: string;
}) {
   return lateOf(data) ? null : (
      <span
         className={cn(
            'inline-flex items-center gap-1.5 text-sm text-muted-foreground',
            className,
         )}
      >
         <ArrowsClockwiseIcon aria-hidden className="size-4" />
         Synced {age(data.channels[0].syncedAt)} ago
      </span>
   );
}

/** Shown above everything else: with old data the rest can't be trusted. */
export function LateAlert({
   data,
   className,
}: {
   data: HomeData;
   className?: string;
}) {
   const late = lateOf(data);

   return late ? (
      <div
         role="alert"
         className={cn(
            'flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm',
            className,
         )}
      >
         <CloudWarningIcon
            aria-hidden
            className="size-5 shrink-0 text-destructive"
         />
         <p className="min-w-60 flex-1">
            <span className="font-medium">
               {late.name} hasn’t synced since {moment(late.syncedAt)}.
            </span>{' '}
            New orders and cancellations may be missing.
         </p>
         <Go href="/integrations/allegro/configuration" variant="outline">
            Check the account
         </Go>
      </div>
   ) : null;
}

/** A link that looks like a button, to the page where the work is done. */
export function Go({
   href,
   children,
   variant = 'ghost',
   size = 'sm',
   className,
}: {
   href: string;
   children: React.ReactNode;
} & Pick<React.ComponentProps<typeof Button>, 'variant' | 'size' | 'className'>) {
   return (
      <Button asChild variant={variant} size={size} className={className}>
         <Link href={href}>
            {children}
            <ArrowRightIcon data-icon="inline-end" />
         </Link>
      </Button>
   );
}
