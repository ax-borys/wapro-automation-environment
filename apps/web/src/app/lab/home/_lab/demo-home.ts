// Demo data for the home page lab. Every variation reads the same data, and
// counts are worked out from the lists, so the numbers agree everywhere.
import {
   addDays,
   format,
   startOfDay,
   startOfMonth,
   subMinutes,
} from 'date-fns';

/** The moment every scenario shows: a Wednesday afternoon before Christmas. */
export const NOW = new Date(2026, 11, 23, 14, 20);

/** What staff have to do, the most urgent first. */
export const TASK_KINDS = [
   'failure',
   'refund',
   'unlinked',
   'receipt',
   'invoice',
   'send',
] as const;

export type TaskKind = (typeof TASK_KINDS)[number];

export type Task = {
   id: string;
   kind: TaskKind;
   externalId: string;
   buyer: string;
   placedAt: Date;
   /** In grosze, like every amount here. */
   total: number;
   items: string;
   /** Why it's waiting, when the kind doesn't say it all. */
   note: string | null;
};

export type Recorded = {
   id: string;
   externalId: string;
   buyer: string;
   at: Date;
   number: string;
   total: number;
};

export type Day = { date: Date; orders: number; revenue: number };

export type DemoChannel = {
   name: string;
   syncedAt: Date;
   /** Syncing keeps failing: new orders may be missing. */
   isLate: boolean;
};

export type HomeData = {
   channels: Array<DemoChannel>;
   tasks: Array<Task>;
   recorded: Array<Recorded>;
   /** Orders placed and receipts recorded, by the hour. */
   hours: Array<{ hour: number; placed: number; recorded: number }>;
   today: { orders: number; revenue: number; recorded: number; sent: number };
   /** The same weekday a week ago, until the same time. */
   weekAgo: { orders: number; revenue: number };
   /** From the 1st of the previous month until today. */
   days: Array<Day>;
   onTheWay: number;
   offers: Array<Offer>;
   shops: Array<{ name: string; today: number; month: number }>;
   /** Orders this month by delivery method, the most used first. */
   deliveries: Array<{ name: string; orders: number }>;
   deliveredToday: number;
   /** Minutes from order to document, the middle order of each of 14 days. */
   recordingTimes: Array<number>;
   refunds: { orders: number; amount: number };
   documents: { receipts: number; invoices: number };
   /** Orders by weekday (Monday first) and hour, in the last four weeks. */
   rhythm: Array<Array<number>>;
};

export type Offer = {
   title: string;
   look: 'poison' | 'box' | 'gel' | 'spray' | 'trap';
   price: number;
   /** Sold on each day of this month. */
   daily: Array<number>;
   units: number;
   revenue: number;
   /** Sold in the same days of the previous month. */
   unitsBefore: number;
   stock: number;
   /** null = it doesn't sell, so it never runs out. */
   daysLeft: number | null;
};

type Row = readonly [
   kind: TaskKind,
   buyer: string,
   minutesAgo: number,
   total: number,
   items: string,
   note?: string,
];

const PASTE = 'Trutka na myszy i szczury, pasta 1 kg';
const STATION = 'Stacja deratyzacyjna na klucz, 3 szt.';
const GEL = 'Żel na karaluchy i prusaki 30 g';
const TRAP = 'Pułapka na myszy drewniana, 4 szt.';
const SPRAY = 'Spray na mole spożywcze 400 ml';

const HOUR = 60;
const DAY = 24 * HOUR;

const usualRows: Array<Row> = [
   ['failure', 'Order not saved yet', 95, 0, 'Unknown', 'Allegro sent an address without a postal code.'],
   ['refund', 'Marta Zielińska', 1 * DAY + 190, 11_980, `2 × ${PASTE}`, 'The buyer cancelled both items after the receipt.'],
   ['refund', 'Fixit Sp. z o.o.', 2 * DAY + 40, 8997, `1 × ${STATION}`, 'The buyer cancelled 1 of 3 items after the receipt.'],
   ['unlinked', 'Tomasz Wrona', 64, 2499, `1 × ${TRAP}`, 'The offer has no WAPRO product.'],
   ['unlinked', 'Ewa Kamińska', 150, 3798, `2 × ${TRAP}`, 'The offer has no WAPRO product.'],
   ['receipt', 'Anna Kowalska', 8, 7489, `1 × ${PASTE}`],
   ['receipt', 'Piotr Nowak', 21, 10_470, `3 × ${GEL}`],
   ['receipt', 'Zofia Lis', 47, 13_279, `2 × ${PASTE}`],
   ['receipt', 'Jan Dąbrowski', 73, 10_296, `1 × ${STATION}`],
   ['receipt', 'Katarzyna Mazur', 118, 5990, `1 × ${PASTE}`],
   ['receipt', 'Michał Wójcik', 166, 4289, `1 × ${SPRAY}`],
   ['receipt', 'Olga Sikora', 214, 17_994, `2 × ${STATION}`],
   ['receipt', 'Rafał Pawlak', 1 * DAY - 35, 6980, `2 × ${GEL}`],
   ['receipt', 'Beata Król', 1 * DAY + 25, 5990, `1 × ${PASTE}`],
   ['invoice', 'Hotel Pod Lipą', 132, 53_982, `6 × ${STATION}`],
   ['invoice', 'Agro-Trans S.A.', 1 * DAY + 80, 119_800, `20 × ${PASTE}`],
   ['send', 'Paweł Zając', 205, 7489, `1 × ${PASTE}`],
   ['send', 'Irena Wilk', 262, 3490, `1 × ${GEL}`],
   ['send', 'Marek Duda', 301, 10_296, `1 × ${STATION}`],
   ['send', 'Julia Kubiak', 1 * DAY + 10, 8578, `2 × ${SPRAY}`],
   ['send', 'Piekarnia Kłos', 4 * DAY + 130, 23_960, `4 × ${PASTE}`, 'Partly shipped: 1 of 4 items left.'],
];

const extraRows: Array<Row> = [
   ['failure', 'Order not saved yet', 312, 0, 'Unknown', 'Allegro sent a price without a currency.'],
   ['failure', 'Order not saved yet', 1 * DAY + 45, 0, 'Unknown', 'Allegro sent an address without a postal code.'],
   ['failure', 'Order not saved yet', 1 * DAY + 90, 0, 'Unknown', 'Allegro sent an address without a postal code.'],
   ['unlinked', 'Adam Górski', 330, 4289, `1 × ${SPRAY}`, 'The delivery method has no WAPRO product.'],
   ['receipt', 'Natalia Baran', 318, 6980, `2 × ${GEL}`],
   ['receipt', 'Krzysztof Szewczyk-Wojciechowski', 352, 5990, `1 × ${PASTE}`],
   ['receipt', 'Lena Czarnecka', 1 * DAY + 140, 8997, `1 × ${STATION}`],
   ['receipt', 'Igor Maj', 1 * DAY + 200, 3490, `1 × ${GEL}`],
   ['receipt', 'Halina Sowa', 2 * DAY + 60, 11_980, `2 × ${PASTE}`],
   ['receipt', 'Dorota Bąk', 2 * DAY + 95, 4998, `2 × ${TRAP}`],
   ['send', 'Wiktor Kos', 2 * DAY + 15, 5990, `1 × ${PASTE}`],
   ['send', 'Alicja Rutkowska', 3 * DAY + 20, 10_470, `3 × ${GEL}`],
];

/** Made up, but the same on every load. */
const idOf = (seed: number) =>
   ((seed * 2_654_435_761) % 4_294_967_296).toString(16).padStart(8, '0');

const toTask = (
   [kind, buyer, minutesAgo, total, items, note]: Row,
   index: number,
): Task => ({
   id: `task-${index}`,
   kind,
   externalId: idOf(index + 7),
   buyer,
   placedAt: subMinutes(NOW, minutesAgo),
   total,
   items,
   note: note ?? null,
});

const recorded: Array<Recorded> = (
   [
      ['Paweł Zając', 26, 7489],
      ['Irena Wilk', 28, 3490],
      ['Marek Duda', 31, 10_296],
      ['Barbara Lewandowska', 88, 5990],
      ['Szymon Kaczmarek', 91, 14_960],
      ['Ogrody Botaniczne', 94, 35_988],
      ['Monika Jabłońska', 97, 3490],
   ] as const
).map(([buyer, minutesAgo, total], index) => ({
   id: `recorded-${index}`,
   externalId: idOf(index + 101),
   buyer,
   at: subMinutes(NOW, minutesAgo),
   number: `P/${String(1482 - index).padStart(6, '0')}`,
   total,
}));

const PLACED = [1, 0, 0, 0, 0, 1, 1, 2, 3, 5, 6, 5, 6, 5, 2];
const RECORDED = [0, 0, 0, 0, 0, 0, 0, 0, 10, 7, 0, 2, 4, 3, 0];

const hoursOf = (counts: { placed: Array<number>; recorded: Array<number> }) =>
   Array.from({ length: 24 }, (_, hour) => ({
      hour,
      placed: counts.placed[hour] ?? 0,
      recorded: counts.recorded[hour] ?? 0,
   }));

const sum = (values: Array<number>) => values.reduce((a, b) => a + b, 0);

/** Quieter weekends, busier Mondays, and a slow rise towards Christmas. */
function pastDays(): Array<Day> {
   const first = startOfMonth(addDays(startOfMonth(NOW), -1));
   const days: Array<Day> = [];

   for (let date = first; date < startOfDay(NOW); date = addDays(date, 1)) {
      const index = days.length;
      const weekday = date.getDay();
      const base = weekday === 0 || weekday === 6 ? 24 : 38;
      const wave = ((index * 7) % 11) - 5;
      const orders = base + (weekday === 1 ? 8 : 0) + wave + Math.floor(index / 7);

      days.push({
         date,
         orders,
         revenue: orders * (8400 + ((index * 5) % 9) * 260),
      });
   }

   return days;
}

/** Splits a month's units over its days, following how the offer is doing. */
function dailyUnits(
   units: number,
   unitsBefore: number,
   seed: number,
): Array<number> {
   const slope = Math.max(-0.3, Math.min(0.9, (units / unitsBefore - 1) * 2));
   const weights = Array.from(
      { length: NOW.getDate() },
      (_, day) =>
         Math.max(1, 9 + day * slope + 2.5 * Math.sin((day + seed) / 1.7)),
   );
   const all = sum(weights);
   let given = 0;
   let weightSoFar = 0;

   return weights.map((weight) => {
      weightSoFar += weight;
      const until = Math.round((units * weightSoFar) / all);
      const own = until - given;

      given = until;

      return own;
   });
}

type OfferRow = readonly [
   title: string,
   look: Offer['look'],
   price: number,
   units: number,
   unitsBefore: number,
   stock: number,
];

const offerRows: Array<OfferRow> = [
   [PASTE, 'poison', 5990, 214, 171, 38],
   [STATION, 'box', 8997, 131, 139, 412],
   [GEL, 'gel', 3490, 118, 84, 9],
   [SPRAY, 'spray', 4289, 76, 70, 154],
   [TRAP, 'trap', 2499, 59, 66, 0],
   ['Trutka zbożowa na myszy 500 g', 'poison', 3290, 47, 31, 260],
   ['Lep na muchy, 10 szt.', 'trap', 1490, 33, 58, 87],
];

const toOffer = (
   [title, look, price, units, unitsBefore, stock]: OfferRow,
   index: number,
): Offer => ({
   title,
   look,
   price,
   daily: dailyUnits(units, unitsBefore, index * 3),
   units,
   revenue: units * price,
   unitsBefore,
   stock,
   daysLeft: units ? Math.floor(stock / (units / NOW.getDate())) : null,
});

const rhythm = Array.from({ length: 7 }, (_, weekday) =>
   Array.from({ length: 24 }, (__, hour) => {
      const day = weekday > 4 ? 0.55 : 1 + (weekday === 0 ? 0.35 : 0);
      const morning = Math.exp(-(((hour - 10.5) / 2.6) ** 2)) * 21;
      const evening = Math.exp(-(((hour - 20) / 1.9) ** 2)) * 15;

      return Math.round((morning + evening) * day + ((weekday + hour) % 3));
   }),
);

function homeData({
   rows,
   placed = PLACED,
   done = RECORDED,
   sent = 22,
   isStocked = false,
   isLate = false,
}: {
   rows: Array<Row>;
   placed?: Array<number>;
   done?: Array<number>;
   sent?: number;
   /** Nothing runs out. */
   isStocked?: boolean;
   isLate?: boolean;
}): HomeData {
   const orders = sum(placed);
   const revenue = orders * 9314;

   return {
      channels: [
         { name: 'Main shop', syncedAt: subMinutes(NOW, 4), isLate: false },
         {
            name: 'Second shop',
            syncedAt: subMinutes(NOW, isLate ? 281 : 4),
            isLate,
         },
      ],
      tasks: rows.map(toTask),
      recorded,
      hours: hoursOf({ placed, recorded: done }),
      today: { orders, revenue, recorded: sum(done), sent },
      weekAgo: { orders: 33, revenue: 319_440 },
      days: [...pastDays(), { date: startOfDay(NOW), orders, revenue }],
      onTheWay: 64,
      offers: offerRows
         .map((row): OfferRow =>
            isStocked ? [row[0], row[1], row[2], row[3], row[4], 420] : row,
         )
         .map(toOffer),
      shops: [
         { name: 'Main shop', today: Math.round(revenue * 0.68), month: 5_971_000 },
         { name: 'Second shop', today: Math.round(revenue * 0.32), month: 2_810_000 },
      ],
      deliveries: [
         { name: 'InPost lockers', orders: 498 },
         { name: 'InPost courier', orders: 187 },
         { name: 'DPD courier', orders: 141 },
         { name: 'Allegro One Box', orders: 105 },
      ],
      deliveredToday: 31,
      recordingTimes: [212, 188, 360, 390, 205, 171, 164, 170, 142, 310, 342, 150, 131, 118],
      refunds: { orders: 14, amount: 131_240 },
      documents: { receipts: 871, invoices: 47 },
      rhythm,
   };
}

export const scenarios = {
   busy: { name: 'Usual day', data: homeData({ rows: usualRows }) },
   done: {
      name: 'All done',
      data: homeData({
         rows: [],
         done: [0, 0, 0, 0, 0, 0, 0, 0, 15, 11, 0, 7, 4, 3, 0],
         sent: 41,
         isStocked: true,
      }),
   },
   trouble: {
      name: 'Trouble',
      data: homeData({
         rows: [...usualRows, ...extraRows],
         placed: [1, 0, 0, 0, 0, 1, 1, 2, 3, 3, 2, 3, 2, 3, 1],
         done: [0, 0, 0, 0, 0, 0, 0, 0, 6, 2, 0, 0, 4, 3, 0],
         sent: 9,
         isLate: true,
      }),
   },
} satisfies Record<string, { name: string; data: HomeData }>;

export type ScenarioId = keyof typeof scenarios;

/* ---------- What the variations work out from it ---------- */

export type TaskGroup = {
   kind: TaskKind;
   tasks: Array<Task>;
   oldest: Date;
   total: number;
};

/** The kinds that have something to do, the most urgent first. */
export const groupsOf = ({ tasks }: HomeData): Array<TaskGroup> =>
   TASK_KINDS.flatMap((kind) => {
      const own = tasks
         .filter((task) => task.kind === kind)
         .toSorted((a, b) => +a.placedAt - +b.placedAt);

      return own.length
         ? [{ kind, tasks: own, oldest: own[0].placedAt, total: sum(own.map((t) => t.total)) }]
         : [];
   });

export const tasksOf = (data: HomeData, ...kinds: Array<TaskKind>) =>
   data.tasks
      .filter(({ kind }) => kinds.includes(kind))
      .toSorted((a, b) => +a.placedAt - +b.placedAt);

const totalOf = (days: Array<Day>) => ({
   orders: sum(days.map((d) => d.orders)),
   revenue: sum(days.map((d) => d.revenue)),
});

/** This month so far, and the previous month with the same number of days. */
export function monthsOf({ days }: HomeData) {
   const start = startOfMonth(NOW);
   const current = days.filter(({ date }) => date >= start);
   const previous = days.filter(({ date }) => date < start);

   return {
      current,
      previous,
      now: totalOf(current),
      before: totalOf(previous.slice(0, current.length)),
   };
}

/* ---------- Sales of a period ---------- */

export const PERIODS = { today: 'Today', week: '7 days', month: 'Month' } as const;

export type Period = keyof typeof PERIODS;

export const isPeriod = (value: string): value is Period => value in PERIODS;

export type Sales = {
   revenue: number;
   orders: number;
   before: { revenue: number; orders: number };
   /** What "before" was: "than …". */
   since: string;
   columns: Array<{ key: string; label: string; revenue: number; orders: number }>;
};

const toColumn =
   (label: (day: Day, index: number) => string) =>
   (day: Day, index: number) => ({
      key: format(day.date, 'EEE, d MMM'),
      label: label(day, index),
      revenue: day.revenue,
      orders: day.orders,
   });

export function salesOf(data: HomeData, period: Period): Sales {
   const { today, weekAgo, days, hours } = data;

   if (period === 'today') {
      const each = today.revenue / Math.max(1, today.orders);

      return {
         revenue: today.revenue,
         orders: today.orders,
         before: weekAgo,
         since: 'last Wednesday',
         columns: hours.map(({ hour, placed }) => ({
            key: `${hour}:00–${hour + 1}:00`,
            label: hour % 4 ? '' : `${hour}:00`,
            revenue: Math.round(placed * each),
            orders: placed,
         })),
      };
   }

   if (period === 'week') {
      const last = days.slice(-7);
      // The same weekdays, and the last of them only until the same time.
      const earlier = totalOf(days.slice(-14, -8));

      return {
         ...totalOf(last),
         before: {
            revenue: earlier.revenue + weekAgo.revenue,
            orders: earlier.orders + weekAgo.orders,
         },
         since: 'the 7 days before',
         columns: last.map(toColumn((day) => format(day.date, 'EEE'))),
      };
   }

   const { current, now, before } = monthsOf(data);

   return {
      ...now,
      before,
      since: '1–23 November',
      columns: current.map(
         toColumn((day, index) => (index % 5 ? '' : String(day.date.getDate()))),
      ),
   };
}

/** The best offers of a period, by what they sold or what they earned. */
export function bestOffers(
   { offers }: HomeData,
   period: Period = 'month',
   by: 'units' | 'revenue' = 'units',
): Array<Offer> {
   const length = { today: 1, week: 7, month: NOW.getDate() }[period];

   return offers
      .map((offer) => {
         const units = sum(offer.daily.slice(-length));

         return { ...offer, units, revenue: units * offer.price };
      })
      .toSorted((a, b) => b[by] - a[by]);
}

/** Added up day by day. */
export function addUp(values: Array<number>): Array<number> {
   let total = 0;

   return values.map((value) => (total += value));
}

/** Refunded orders of each period, and how many there were a period earlier. */
const REFUNDS: Record<
   Period,
   { orders: number; amount: number; before: number }
> = {
   today: { orders: 1, amount: 5990, before: 2 },
   week: { orders: 4, amount: 37_820, before: 5 },
   month: { orders: 14, amount: 131_240, before: 17 },
};

export const refundsOf = (period: Period) => REFUNDS[period];

/** Refunded orders and sent orders on each day of this month. */
export const REFUNDED_DAILY = [0, 1, 0, 2, 0, 0, 1, 0, 1, 0, 0, 2, 0, 1, 0, 1, 1, 0, 1, 0, 2, 0, 1];
export const SENT_DAILY = [36, 41, 38, 40, 22, 0, 63, 44, 39, 41, 42, 24, 0, 66, 45, 40, 43, 44, 26, 0, 71, 47, 22];
