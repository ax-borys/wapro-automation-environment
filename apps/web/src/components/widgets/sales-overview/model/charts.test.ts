import type { Period } from '@wae/kernel';
import { emptyOverview } from '@/entities/overview/empty-overview';
import { overviewFixture } from '@/entities/overview/fixture';
import { columnsChartOf, salesByMonthOf, salesPointsOf } from './charts';

const currentOf = (columns: Array<{ name: string; isCurrent: boolean }>) =>
   columns.flatMap(({ name, isCurrent }) => (isCurrent ? [name] : []));

describe('salesPointsOf()', () => {
   it.each<[Period, number, string]>([
      ['today', 24, '14:00–15:00'],
      ['week', 7, 'Wed, 23 Dec'],
      ['month', 23, 'Wed, 23 Dec'],
   ])('adds up to the sales of the period: %s', (period, length, current) => {
      const points = salesPointsOf(overviewFixture, period);
      const { orders, revenue } = overviewFixture.sales[period];

      expect(points).toHaveLength(length);
      expect(points.reduce((sum, point) => sum + point.orders, 0)).toBe(orders);
      expect(points.reduce((sum, point) => sum + point.revenue, 0)).toBe(
         revenue,
      );
      expect(currentOf(points)).toEqual([current]);
   });

   it('has the Polish day and hour, whatever the browser’s are', () => {
      vi.stubEnv('TZ', 'UTC');

      const overview = emptyOverview(new Date('2026-12-22T23:30:00Z'));

      expect(currentOf(salesPointsOf(overview, 'today'))).toEqual([
         '0:00–1:00',
      ]);
      expect(currentOf(salesPointsOf(overview, 'month'))).toEqual([
         'Wed, 23 Dec',
      ]);
      vi.unstubAllEnvs();
   });
});

describe('salesByMonthOf()', () => {
   it('adds up the days of both months', () => {
      const { current, previous } = salesByMonthOf(overviewFixture);

      expect(current.name).toBe('December');
      expect(current.values).toHaveLength(23);
      expect(current.values.slice(0, 3)).toEqual([10_000, 30_000, 60_000]);
      expect(current.values.at(-1)).toBe(overviewFixture.sales.month.revenue);
      expect(previous.name).toBe('November');
      expect(previous.values).toHaveLength(30);
      expect(previous.values.at(-1)).toBe(4_650_000);
   });
});

// The shortest month is the hardest: 1 March has only 29 days to choose from.
describe.each([
   ['2026-12-01T11:00:00Z', 'December', 'November', 30],
   ['2027-03-01T11:00:00Z', 'March', 'February', 28],
])('on the first of a month: %s', (at, month, before, daysBefore) => {
   const overview = emptyOverview(new Date(at));

   it('compares one day with the whole last month', () => {
      const { current, previous } = salesByMonthOf(overview);

      expect([current.name, current.values.length]).toEqual([month, 1]);
      expect([previous.name, previous.values.length]).toEqual([
         before,
         daysBefore,
      ]);
      expect(salesPointsOf(overview, 'month')).toHaveLength(1);
   });

   it.each(['refunded', 'sent'] as const)('has 4 weeks of %s', (id) => {
      const { columns } = columnsChartOf(id, overview, 'month');

      expect(columns).toHaveLength(28);
      expect(currentOf(columns)).toEqual([columns.at(-1)?.name]);
   });
});

describe('columnsChartOf()', () => {
   it('has the figure’s own values', () => {
      const [orders, average, sent] = (
         ['orders', 'average', 'sent'] as const
      ).map((id) => columnsChartOf(id, overviewFixture, 'week').columns);

      expect(orders.at(-1)).toMatchObject({
         value: 3,
         text: '3 orders',
      });
      expect(average.at(-1)).toMatchObject({
         value: 10_000,
         text: '100 zł',
      });
      expect(sent[0]).toEqual({
         name: 'Thu, 26 Nov',
         tick: '26',
         isCurrent: false,
         value: 2,
         text: '2 orders',
      });
   });

   it('tells a day without a document from a quick one', () => {
      const [first, ...rest] = overviewFixture.recording;
      const { columns } = columnsChartOf(
         'recording',
         {
            ...overviewFixture,
            recording: [{ ...first, orders: 0, minutes: null }, ...rest],
         },
         'today',
      );

      expect(columns).toHaveLength(14);
      expect(columns[0]).toMatchObject({ value: 0, text: 'Nothing recorded' });
      expect(columns[1]).toMatchObject({ value: 20, text: '20 min' });
   });

   it('shows less than no time as none', () => {
      const [first, ...rest] = overviewFixture.recording;
      const { columns } = columnsChartOf(
         'recording',
         { ...overviewFixture, recording: [{ ...first, minutes: -2 }, ...rest] },
         'today',
      );

      expect(columns[0]).toMatchObject({ value: 0, text: '0 min' });
   });
});
