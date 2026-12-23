import { subHours, subMinutes } from 'date-fns';
import type { OfferSales, Overview, Task } from '@/entities/overview';
import { mockOverview } from '@/entities/overview/mock';
import { checksOf } from './checks';

const { at } = mockOverview;

const task = (kind: Task['kind'], hoursAgo: number): Task => ({
   id: `${kind}-${hoursAgo}`,
   kind,
   title: 'Anna',
   description: '',
   since: subHours(at, hoursAgo),
});

const offer = (title: string, stock: number, daysLeft: number): OfferSales => ({
   ...mockOverview.offers.month[0],
   title,
   stock,
   daysLeft,
});

const overview = (changes: Partial<Overview>): Overview => ({
   ...mockOverview,
   tasks: [],
   offers: { today: [], week: [], month: [] },
   ...changes,
});

const problemsOf = (changes: Partial<Overview>) =>
   checksOf(overview(changes))
      .filter(({ count }) => count)
      .map(({ id, count, detail }) => [id, count, detail]);

describe('checksOf()', () => {
   it('keeps nine checks when everything is fine', () => {
      expect(checksOf(overview({}))).toHaveLength(9);
      expect(problemsOf({})).toEqual([]);
   });

   it('counts work by its kind, the oldest first', () => {
      const tasks = [task('receipt', 1), task('send', 5), task('receipt', 30)];
      const receipts = checksOf(overview({ tasks })).find(
         ({ id }) => id === 'receipt',
      );

      expect(problemsOf({ tasks })).toEqual([
         ['receipt', 2, 'Oldest waits 1 day'],
         ['send', 1, 'Oldest waits 5 h'],
      ]);
      expect(receipts?.subject).toEqual({
         type: 'tasks',
         tasks: [tasks[2], tasks[0]],
      });
   });

   it('tells offers without stock from ones that run out', () => {
      const month = [
         offer('Paste', 38, 4),
         offer('Trap', 0, 0),
         offer('Gel', 1, 0),
         offer('Box', 400, 60),
      ];

      expect(problemsOf({ offers: { today: [], week: [], month } })).toEqual([
         ['sold-out', 1, 'Trap'],
         ['running-out', 2, 'First one in 1 day'],
      ]);
   });

   it('reports a connected channel that stopped syncing', () => {
      const [channel] = mockOverview.channels;
      const lastSyncedAt = subMinutes(at, 281);

      expect(
         problemsOf({
            channels: [
               channel,
               { ...channel, name: 'Second', lastSyncedAt },
               { ...channel, name: 'Old', lastSyncedAt, disabledAt: at },
            ],
         }),
      ).toEqual([['sync', 1, 'Second, since 23 Dec, 09:39']]);
   });
});
