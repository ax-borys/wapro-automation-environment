// Made-up data for the home page, the same on every load. Delete it together
// with public/mock once the page has real numbers.
import {
   addDays,
   format,
   startOfDay,
   startOfMonth,
   subDays,
   subMinutes,
   subMonths,
} from 'date-fns';
import type {
   DailyValue,
   OfferSales,
   Overview,
   Period,
   PeriodSales,
   SalesPoint,
   Task,
   TaskKind,
} from './types';

const at = new Date(2026, 11, 23, 14, 20);
const today = startOfDay(at);
const DAY = 24 * 60;

const PASTE = 'Trutka na myszy i szczury, pasta 1 kg';
const STATION = 'Stacja deratyzacyjna na klucz, 3 szt.';
const GEL = 'Żel na karaluchy i prusaki 30 g';
const TRAP = 'Pułapka na myszy drewniana, 4 szt.';
const SPRAY = 'Spray na mole spożywcze 400 ml';

const taskRows: Array<
   readonly [
      kind: TaskKind,
      title: string,
      minutesAgo: number,
      description: string,
   ]
> = [
   ['failure', 'Order not saved yet', 95, 'Allegro sent an address without a postal code.'],
   ['refund', 'Marta Zielińska', DAY + 190, 'The buyer cancelled both items after the receipt.'],
   ['refund', 'Fixit Sp. z o.o.', 2 * DAY + 40, 'The buyer cancelled 1 of 3 items after the receipt.'],
   ['unlinked', 'Tomasz Wrona', 64, 'The offer has no WAPRO product.'],
   ['unlinked', 'Ewa Kamińska', 150, 'The offer has no WAPRO product.'],
   ['receipt', 'Anna Kowalska', 8, `1 × ${PASTE}`],
   ['receipt', 'Piotr Nowak', 21, `3 × ${GEL}`],
   ['receipt', 'Zofia Lis', 47, `2 × ${PASTE}`],
   ['receipt', 'Jan Dąbrowski', 73, `1 × ${STATION}`],
   ['receipt', 'Katarzyna Mazur', 118, `1 × ${PASTE}`],
   ['receipt', 'Michał Wójcik', 166, `1 × ${SPRAY}`],
   ['receipt', 'Olga Sikora', 214, `2 × ${STATION}`],
   ['receipt', 'Rafał Pawlak', DAY - 35, `2 × ${GEL}`],
   ['receipt', 'Beata Król', DAY + 25, `1 × ${PASTE}`],
   ['invoice', 'Hotel Pod Lipą', 132, `6 × ${STATION}`],
   ['invoice', 'Agro-Trans S.A.', DAY + 80, `20 × ${PASTE}`],
   ['send', 'Paweł Zając', 205, `1 × ${PASTE}`],
   ['send', 'Irena Wilk', 262, `1 × ${GEL}`],
   ['send', 'Marek Duda', 301, `1 × ${STATION}`],
   ['send', 'Julia Kubiak', DAY + 10, `2 × ${SPRAY}`],
   ['send', 'Piekarnia Kłos', 4 * DAY + 130, 'Partly shipped: 1 of 4 items left.'],
];

const tasks = taskRows.map(
   ([kind, title, minutesAgo, description], i): Task => ({
      id: `task-${i}`,
      kind,
      title,
      description,
      since: subMinutes(at, minutesAgo),
   }),
);

/* ---------- Sales ---------- */

type Day = { date: Date; orders: number; revenue: number };

const HOURLY_ORDERS = [1, 0, 0, 0, 0, 1, 1, 2, 3, 5, 6, 5, 6, 5, 2];
const AVERAGE_ORDER = 9314;
const LAST_WEDNESDAY = { orders: 33, revenue: 319_440 };

const ordersToday = HOURLY_ORDERS.reduce((a, b) => a + b, 0);
const monthStart = startOfMonth(at);

/** Busy Mondays, quiet weekends and a slow rise towards Christmas. */
function pastDay(date: Date, i: number): Day {
   const weekday = date.getDay();
   const base = weekday === 0 || weekday === 6 ? 24 : 38;
   const orders =
      base +
      (weekday === 1 ? 8 : 0) +
      (((i * 7) % 11) - 5) +
      Math.floor(i / 7);

   return { date, orders, revenue: orders * (8400 + ((i * 5) % 9) * 260) };
}

function allDays(): Array<Day> {
   const days: Array<Day> = [];

   for (let date = subMonths(monthStart, 1); date < today; date = addDays(date, 1)) {
      days.push(pastDay(date, days.length));
   }

   return [
      ...days,
      { date: today, orders: ordersToday, revenue: ordersToday * AVERAGE_ORDER },
   ];
}

const days = allDays();
const thisMonth = days.filter(({ date }) => date >= monthStart);
const lastMonth = days.filter(({ date }) => date < monthStart);

const totalsOf = (some: Array<Day>) => ({
   orders: some.reduce((sum, { orders }) => sum + orders, 0),
   revenue: some.reduce((sum, { revenue }) => sum + revenue, 0),
});

const pointsOf = (
   some: Array<Day>,
   tickOf: (date: Date, i: number) => string | null,
): Array<SalesPoint> =>
   some.map(({ date, orders, revenue }, i) => ({
      name: format(date, 'EEE, d MMM'),
      tick: tickOf(date, i),
      orders,
      revenue,
      isCurrent: i === some.length - 1,
   }));

const weekBefore = totalsOf(days.slice(-14, -8));

const sales: Record<Period, PeriodSales> = {
   today: {
      ...totalsOf(days.slice(-1)),
      before: LAST_WEDNESDAY,
      refunded: { orders: 1, amount: 5990 },
      points: Array.from({ length: 24 }, (_, hour) => ({
         name: `${hour}:00–${hour + 1}:00`,
         tick: hour % 4 ? null : `${hour}:00`,
         orders: HOURLY_ORDERS[hour] ?? 0,
         revenue: (HOURLY_ORDERS[hour] ?? 0) * AVERAGE_ORDER,
         isCurrent: hour === at.getHours(),
      })),
   },
   week: {
      ...totalsOf(days.slice(-7)),
      before: {
         orders: weekBefore.orders + LAST_WEDNESDAY.orders,
         revenue: weekBefore.revenue + LAST_WEDNESDAY.revenue,
      },
      refunded: { orders: 4, amount: 37_820 },
      points: pointsOf(days.slice(-7), (date) => format(date, 'EEE')),
   },
   month: {
      ...totalsOf(thisMonth),
      before: totalsOf(lastMonth.slice(0, thisMonth.length)),
      refunded: { orders: 14, amount: 131_240 },
      points: pointsOf(thisMonth, (date, i) =>
         i % 5 ? null : format(date, 'd'),
      ),
   },
};

/** One value a day, the last one today. */
const byDay = (values: Array<number>): Array<DailyValue> =>
   values.map((value, i) => ({
      date: subDays(today, values.length - 1 - i),
      value,
   }));

const revenueByDay = (some: Array<Day>): Array<DailyValue> =>
   some.map(({ date, revenue }) => ({ date, value: revenue }));

/* ---------- Offers ---------- */

const offerRows = [
   { title: PASTE, picture: 'rat', price: 5990, units: { today: 13, week: 78, month: 214 }, growth: 1.25, stock: 38 },
   { title: STATION, picture: 'box', price: 8997, units: { today: 6, week: 39, month: 131 }, growth: 0.94, stock: 412 },
   { title: GEL, picture: 'bug', price: 3490, units: { today: 7, week: 44, month: 118 }, growth: 1.4, stock: 9 },
   { title: SPRAY, picture: 'spray', price: 4289, units: { today: 3, week: 25, month: 76 }, growth: 1.09, stock: 154 },
   { title: TRAP, picture: 'trap', price: 2499, units: { today: 2, week: 15, month: 59 }, growth: 0.89, stock: 0 },
   { title: 'Trutka zbożowa na myszy 500 g', picture: 'rat', price: 3290, units: { today: 3, week: 18, month: 47 }, growth: 1.52, stock: 260 },
   { title: 'Lep na muchy, 10 szt.', picture: 'trap', price: 1490, units: { today: 1, week: 7, month: 33 }, growth: 0.57, stock: 87 },
] as const;

const offersOf = (period: Period): Array<OfferSales> =>
   offerRows
      .map(({ title, picture, price, units, growth, stock }) => ({
         id: title,
         title,
         imgSrc: `/mock/offers/${picture}.svg`,
         units: units[period],
         revenue: units[period] * price,
         unitsBefore: Math.round(units[period] / growth),
         stock,
         daysLeft: Math.floor(stock / (units.month / at.getDate())),
      }))
      .toSorted((a, b) => b.units - a.units);

/** Most orders come before noon, some in the evening. */
const ordersByHour = Array.from({ length: 7 }, (_, weekday) =>
   Array.from({ length: 24 }, (__, hour) => {
      const share = weekday > 4 ? 0.55 : weekday ? 1 : 1.35;
      const morning = Math.exp(-(((hour - 10.5) / 2.6) ** 2)) * 21;
      const evening = Math.exp(-(((hour - 20) / 1.9) ** 2)) * 15;

      return Math.round((morning + evening) * share + ((weekday + hour) % 3));
   }),
);

const channel = (name: string) => ({
   id: name,
   name,
   lastSyncedAt: subMinutes(at, 4),
   createdAt: subMonths(at, 6),
   disabledAt: null,
});

export const mockOverview: Overview = {
   at,
   channels: [channel('Main shop'), channel('Second shop')],
   tasks,
   doneToday: { recorded: 26, sent: 22, delivered: 31 },
   sales,
   months: { current: revenueByDay(thisMonth), previous: revenueByDay(lastMonth) },
   refundedByDay: byDay([0, 1, 0, 2, 0, 0, 1, 0, 1, 0, 0, 2, 0, 1, 1, 1, 0, 0, 1, 0, 2, 0, 1]),
   sentByDay: byDay([36, 41, 38, 40, 22, 0, 63, 44, 39, 41, 42, 24, 0, 66, 45, 40, 43, 44, 26, 0, 71, 47, 22]),
   recordingTimes: byDay([212, 188, 360, 390, 205, 171, 164, 170, 142, 310, 342, 150, 131, 118]),
   onTheWay: 64,
   offers: {
      today: offersOf('today'),
      week: offersOf('week'),
      month: offersOf('month'),
   },
   ordersByHour,
   deliveries: [
      { name: 'InPost lockers', orders: 498 },
      { name: 'InPost courier', orders: 187 },
      { name: 'DPD courier', orders: 141 },
      { name: 'Allegro One Box', orders: 105 },
   ],
};
