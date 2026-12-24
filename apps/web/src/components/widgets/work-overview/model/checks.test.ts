import type { Channel, OfferStock, Overview, Task } from '@wae/contract';
import { subHours, subMinutes } from 'date-fns';
import { AT } from '@/entities/overview/fixture';
import type { CheckId, Facts } from './checks';
import { checksOf } from './checks';

const task = (kind: Task['kind'], hoursAgo: number): Task => ({
   id: `${kind}-${hoursAgo}`,
   kind,
   orderId: `${kind}-${hoursAgo}`,
   buyer: 'Anna',
   items: [],
   reason: null,
   waitingSinceAt: subHours(AT, hoursAgo),
});

const offer = (title: string, stock: number, daysLeft: number): OfferStock => ({
   id: title,
   title,
   imgSrc: null,
   stock,
   daysLeft,
});

const channel = (name: string, overrides: Partial<Channel> = {}): Channel => ({
   id: name,
   type: 'ALLEGRO',
   externalId: name,
   name,
   syncCursor: null,
   lastSyncedAt: subMinutes(AT, 4),
   connectedAt: subHours(AT, 999),
   cancellationWindow: 0,
   retryWindow: 0,
   shippingWindow: 0,
   disabledAt: null,
   createdAt: subHours(AT, 999),
   updatedAt: subHours(AT, 999),
   ...overrides,
});

const stock = (
   lowStock: Array<OfferStock>,
   stockSyncedAt: Overview['stockSyncedAt'] = subMinutes(AT, 10),
) => ({ lowStock, stockSyncedAt });

const facts = (changes: Partial<Facts>): Facts => ({
   channels: [channel('Main')],
   tasks: [],
   stock: stock([]),
   now: AT,
   ...changes,
});

const statesOf = (changes: Partial<Facts>) =>
   Object.fromEntries(
      checksOf(facts(changes)).map(({ id, state }) => [id, state]),
   );

const problemsOf = (changes: Partial<Facts>) =>
   checksOf(facts(changes)).flatMap((check) =>
      check.state === 'problem' ? [[check.id, check.count, check.detail]] : [],
   );

const subjectOf = (id: CheckId, changes: Partial<Facts>) => {
   const check = checksOf(facts(changes)).find((c) => c.id === id);

   return check?.state === 'problem' ? check.subject : null;
};

describe('checksOf()', () => {
   it('keeps nine checks when everything is fine', () => {
      const states = Object.values(statesOf({}));

      expect(states).toHaveLength(9);
      expect(new Set(states)).toEqual(new Set(['fine']));
   });

   it('never says fine about what isn’t loaded', () => {
      const nothing = statesOf({ channels: null, tasks: null, stock: null });

      expect(new Set(Object.values(nothing))).toEqual(new Set(['loading']));
      // What another page has loaded is there at once.
      expect(
         statesOf({ stock: null, tasks: [task('receipt', 1)] }),
      ).toMatchObject({
         sync: 'fine',
         receipt: 'problem',
         invoice: 'fine',
         'sold-out': 'loading',
         'running-out': 'loading',
      });
   });

   it('counts work by its kind, and lists it in the given order', () => {
      const tasks = [task('receipt', 30), task('send', 5), task('receipt', 1)];

      expect(problemsOf({ tasks })).toEqual([
         ['receipt', 2, 'Oldest waits 1 day'],
         ['send', 1, 'Oldest waits 5 h'],
      ]);
      expect(subjectOf('receipt', { tasks })).toEqual({
         type: 'tasks',
         tasks: [tasks[0], tasks[2]],
      });
   });

   it('tells offers without stock from ones that run out', () => {
      const [trap, box, paste, gel] = [
         offer('Trap', 0, 0),
         offer('Box', 0, 0),
         offer('Paste', 1, 0),
         offer('Gel', 38, 3),
      ];
      const changes = { stock: stock([trap, box, paste, gel]) };

      expect(problemsOf(changes)).toEqual([
         ['sold-out', 2, 'Trap'],
         ['running-out', 2, 'First one in 1 day'],
      ]);
      expect(subjectOf('sold-out', changes)).toEqual({
         type: 'offers',
         offers: [trap, box],
      });
      expect(subjectOf('running-out', changes)).toEqual({
         type: 'offers',
         offers: [paste, gel],
      });
   });

   it.each([
      ['10 minutes ago', subMinutes(AT, 10), 'fine'],
      ['61 minutes ago', subMinutes(AT, 61), 'unknown'],
      ['never', null, 'unknown'],
   ])('with stock copied %s and nothing low', (_, syncedAt, state) => {
      expect(statesOf({ stock: stock([], syncedAt) })).toMatchObject({
         'sold-out': state,
         'running-out': state,
      });
   });

   it('shows a problem also when the stock is old', () => {
      const old = stock([offer('Gel', 38, 3)], subMinutes(AT, 61));

      expect(problemsOf({ stock: old })).toEqual([
         ['running-out', 1, 'First one in 3 days'],
      ]);
      expect(statesOf({ stock: old })['sold-out']).toBe('unknown');
   });

   it.each([
      ['there are no channels', []],
      ['all are disabled', [channel('Old', { disabledAt: AT })]],
   ])('says that no shop is connected when %s', (_, channels) => {
      expect(statesOf({ channels }).sync).toBe('not-connected');
      expect(problemsOf({ channels })).toEqual([]);
   });

   it('reports a connected channel that stopped syncing', () => {
      const lastSyncedAt = subMinutes(AT, 281);

      expect(
         problemsOf({
            channels: [
               channel('Main'),
               channel('Second', { lastSyncedAt }),
               channel('Old', { lastSyncedAt, disabledAt: AT }),
            ],
         }),
      ).toEqual([['sync', 1, 'Second, since 23 Dec, 09:39']]);
   });
});
