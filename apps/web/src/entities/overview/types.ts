import type { Channel } from '@wae/contract';

/** What the numbers of the home page are for, and what the switch calls it. */
export const PERIODS = {
   today: 'Today',
   week: '7 days',
   month: 'Month',
} as const;

export type Period = keyof typeof PERIODS;

/** Work that waits for staff, by where it's done. */
export type TaskKind =
   /** The order couldn't be saved. */
   | 'failure'
   /** An offer or delivery has no WAPRO product. */
   | 'unlinked'
   | 'refund'
   | 'receipt'
   | 'invoice'
   /** Recorded, but some items have no parcel. */
   | 'send';

export type Task = {
   id: string;
   kind: TaskKind;
   /** The buyer, or what's known when the order couldn't be read. */
   title: string;
   /** What was ordered, or why it's waiting. */
   description: string;
   since: Date;
};

export type OfferSales = {
   id: string;
   title: string;
   /** null = the channel sent no picture. */
   imgSrc: string | null;
   units: number;
   /** In grosze, like every amount here. */
   revenue: number;
   /** Units in the period before. */
   unitsBefore: number;
   stock: number;
   /** At the pace of this month. null = it doesn't sell. */
   daysLeft: number | null;
};

type Totals = { orders: number; revenue: number };

/** One hour or day of a period. */
export type SalesPoint = Totals & {
   name: string;
   /** Under the axis. null = no room for it. */
   tick: string | null;
   /** The hour or day that's still going on. */
   isCurrent: boolean;
};

export type PeriodSales = Totals & {
   /** The same part of the period before. */
   before: Totals;
   refunded: { orders: number; amount: number };
   points: Array<SalesPoint>;
};

export type DailyValue = { date: Date; value: number };

/** Everything the home page shows. */
export type Overview = {
   /** The moment the numbers are from. */
   at: Date;
   channels: Array<
      Pick<Channel, 'id' | 'name' | 'lastSyncedAt' | 'createdAt' | 'disabledAt'>
   >;
   tasks: Array<Task>;
   doneToday: { recorded: number; sent: number; delivered: number };
   sales: Record<Period, PeriodSales>;
   /** Revenue of each day. */
   months: { current: Array<DailyValue>; previous: Array<DailyValue> };
   /** Orders. */
   refundedByDay: Array<DailyValue>;
   /** Orders. */
   sentByDay: Array<DailyValue>;
   /** Minutes from order to document, the last 14 days. */
   recordingTimes: Array<DailyValue>;
   /** Orders with a parcel that hasn't arrived. */
   onTheWay: number;
   /** The best first. */
   offers: Record<Period, Array<OfferSales>>;
   /** Orders by weekday (Monday first) and hour, the last four weeks. */
   ordersByHour: Array<Array<number>>;
   /** Orders of this month by delivery method, the most used first. */
   deliveries: Array<{ name: string; orders: number }>;
};
