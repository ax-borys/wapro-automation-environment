import type { Task } from '@wae/contract';
import { orderTextOf, taskKeyOf, tasksByOrder, taskTextOf } from './tasks';

const task = (overrides: Partial<Task>): Task => ({
   id: 'order',
   kind: 'receipt',
   orderId: 'order',
   buyer: 'Anna Nowak',
   items: [
      { title: 'Mug', quantity: 2 },
      { title: 'Spoon', quantity: 1 },
   ],
   reason: null,
   waitingSinceAt: new Date('2026-12-23T10:00:00Z'),
   ...overrides,
});

const failure = (id: string, orderId: string | null) =>
   task({
      id,
      kind: 'failure',
      orderId,
      buyer: null,
      items: [],
      reason: 'The total is wrong.',
   });

const items = '2 × Mug, 1 × Spoon';

const at = (hour: number) => new Date(Date.UTC(2026, 11, 23, hour));

describe('taskTextOf()', () => {
   it.each([
      [
         'an order that isn’t in WAE',
         failure('failure', null),
         'Order not saved yet',
         'The total is wrong.',
      ],
      [
         'a change of an order',
         failure('failure', 'order'),
         'Change not saved yet',
         'The total is wrong.',
      ],
      [
         'unlinked items',
         task({ kind: 'unlinked' }),
         'Anna Nowak',
         'Not linked: Mug, Spoon',
      ],
      [
         'a refund',
         task({ kind: 'refund' }),
         'Anna Nowak',
         `Cancelled after recording: ${items}`,
      ],
      ['a receipt', task({ kind: 'receipt' }), 'Anna Nowak', items],
      ['an invoice', task({ kind: 'invoice' }), 'Anna Nowak', items],
      ['a parcel', task({ kind: 'send' }), 'Anna Nowak', items],
      ['an unknown buyer', task({ buyer: null }), 'No name given', items],
   ])('words %s', (_, given, title, description) => {
      expect(taskTextOf(given)).toEqual({ title, description });
   });
});

it('tells the tasks of one order apart', () => {
   const tasks = [
      task({ kind: 'refund' }),
      task({ kind: 'send' }),
      failure('failure', 'order'),
   ];

   expect(new Set(tasks.map((t) => taskKeyOf(t))).size).toBe(3);
});

describe('tasksByOrder()', () => {
   it('has each order once, what waits longest first', () => {
      const orders = tasksByOrder([
         task({ kind: 'send', waitingSinceAt: at(8) }),
         { ...failure('failure-1', null), waitingSinceAt: at(9) },
         task({ id: 'other', orderId: 'other', waitingSinceAt: at(10) }),
         task({ kind: 'receipt', waitingSinceAt: at(11) }),
      ]);

      expect(
         orders.map(({ id, waitingSinceAt }) => [id, waitingSinceAt]),
      ).toEqual([
         ['order', at(8)],
         ['failure-1', at(9)],
         ['other', at(10)],
      ]);
   });

   it('starts with what comes first, whatever waits longest', () => {
      const [{ next, others }] = tasksByOrder([
         task({ kind: 'send' }),
         task({ kind: 'receipt' }),
         task({ kind: 'unlinked' }),
         failure('failure', 'order'),
      ]);

      expect([next, ...others].map(({ kind }) => kind)).toEqual([
         'failure',
         'unlinked',
         'receipt',
         'send',
      ]);
   });
});

it.each([
   [
      'an order with a failed change',
      [failure('failure', 'order'), task({ kind: 'receipt' })],
      { title: 'Anna Nowak', description: items },
   ],
   [
      'an order that isn’t linked',
      [
         task({ kind: 'unlinked', items: [{ title: 'Spoon', quantity: 1 }] }),
         task({ kind: 'receipt' }),
      ],
      { title: 'Anna Nowak', description: items },
   ],
   [
      'an order with only a refund',
      [task({ kind: 'refund' })],
      {
         title: 'Anna Nowak',
         description: `Cancelled after recording: ${items}`,
      },
   ],
   [
      'an order that isn’t in WAE',
      [failure('failure', null)],
      { title: 'Order not saved yet', description: 'The total is wrong.' },
   ],
])('orderTextOf() says what’s in %s', (_, tasks, text) => {
   expect(orderTextOf(tasksByOrder(tasks)[0])).toEqual(text);
});
