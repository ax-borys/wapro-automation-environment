import { overviewSchema } from '@wae/contract';
import * as v from 'valibot';
import { emptyOverview } from './empty-overview';
import { overviewFixture } from './fixture';

describe('emptyOverview()', () => {
   it('has every hour and day, with nothing in them', () => {
      const overview = emptyOverview(new Date('2026-12-23T13:20:00Z'));
      const { hours, days, recording, ordersByHour, offers } = overview;

      expect(v.parse(overviewSchema, overview)).toEqual(overview);
      expect(hours.map(({ hour }) => hour)).toEqual([...Array(24).keys()]);
      expect(days).toHaveLength(53);
      expect(days[0].day).toBe('2026-11-01');
      expect(days.at(-1)?.day).toBe('2026-12-23');
      expect(recording).toHaveLength(14);
      expect(recording.at(-1)?.day).toBe('2026-12-23');
      expect(ordersByHour).toEqual(Array(7).fill(Array(24).fill(0)));
      expect(offers).toEqual({ today: [], week: [], month: [] });
   });

   it('has the Polish day just after midnight', () => {
      const { days } = emptyOverview(new Date('2026-12-31T23:30:00Z'));

      expect(days[0].day).toBe('2026-12-01');
      expect(days.at(-1)?.day).toBe('2027-01-01');
   });
});

it('has a fixture the API could send', () => {
   expect(v.parse(overviewSchema, overviewFixture)).toEqual(overviewFixture);
});
