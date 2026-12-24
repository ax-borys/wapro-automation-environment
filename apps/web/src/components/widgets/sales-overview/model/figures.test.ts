import type { Overview } from '@wae/contract';
import { overviewFixture } from '@/entities/overview/fixture';
import type { FigureId } from './figures';
import { averageOf, figuresOf } from './figures';

type FigureArgs = Parameters<typeof figuresOf>;

const valuesOf = (...args: FigureArgs) =>
   Object.fromEntries(figuresOf(...args).map(({ id, value }) => [id, value]));

const contextOf = (id: FigureId, ...args: FigureArgs) =>
   figuresOf(...args).find((figure) => figure.id === id)?.context;

type RecordingRow = Overview['recording'][number];

/** The fixture with another row so many days ago. */
const recordedOn = (
   daysAgo: number,
   changes: Partial<RecordingRow>,
): Overview => ({
   ...overviewFixture,
   recording: overviewFixture.recording.map((row, i) =>
      i === 13 - daysAgo ? { ...row, ...changes } : row,
   ),
});

const nothingRecorded = (daysAgo: number) =>
   recordedOn(daysAgo, { orders: 0, minutes: null });

describe('figuresOf()', () => {
   it('follows the period, except for what is about today', () => {
      expect(valuesOf(overviewFixture, 'today', 0)).toEqual({
         sales: 30_000,
         orders: 3,
         average: 10_000,
         refunded: 5000,
         recording: 140,
         sent: 2,
      });
      expect(valuesOf(overviewFixture, 'month', 0)).toEqual({
         sales: 2_560_000,
         orders: 256,
         average: 10_000,
         refunded: 70_000,
         recording: 140,
         sent: 2,
      });
   });

   it('says how many orders still have to be sent, once that’s known', () => {
      expect(contextOf('sent', overviewFixture, 'month', 5)).toBe('5 to send');
      expect(contextOf('sent', overviewFixture, 'month', null)).toBeNull();
   });

   it.each([
      [
         'both days',
         overviewFixture,
         140,
         { now: 140, before: 70, isLessBetter: true },
      ],
      ['only a week ago', nothingRecorded(0), null, null],
      ['only today', nothingRecorded(7), 140, null],
   ])(
      'compares recording with a week ago: recorded on %s',
      (_, overview, value, context) => {
         expect(valuesOf(overview, 'today', 0).recording).toBe(value);
         expect(contextOf('recording', overview, 'today', 0)).toEqual(context);
      },
   );

   it('shows less than no time as none, also in the change', () => {
      const today = recordedOn(0, { minutes: -2 });

      expect(valuesOf(today, 'today', 0).recording).toBe(0);
      expect(contextOf('recording', today, 'today', 0)).toMatchObject({
         now: 0,
         before: 70,
      });
      expect(
         contextOf('recording', recordedOn(7, { minutes: -2 }), 'today', 0),
      ).toMatchObject({ now: 140, before: 0 });
   });
});

it('has no average without orders', () => {
   expect(averageOf({ orders: 0, revenue: 0 })).toBe(0);
   expect(averageOf({ orders: 4, revenue: 10_000 })).toBe(2500);
});
