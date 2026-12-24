import { setImmediate } from 'node:timers/promises';
import type { FullOrder } from '@wae/contract';
import type { OpenFailure } from './api/orders';
import { fetchAttention, fetchWorklist } from './api/orders';
import { changeOrders, loadOrders } from './load-orders';
import { loadWorkList, reloadWorkList } from './load-work-list';
import { useOrdersStore } from './orders.store';
import { showDismissal } from './show-dismissal';
import { failure, fullOrder, item, shipping } from './utils/fixtures';
import { useWorkListStore } from './work-list.store';

vi.mock('./api/orders');

const NOW = new Date('2026-12-24T12:00:00');
const YESTERDAY = new Date('2026-12-23T12:00:00');

const pending = (id: string, day = 1, overrides: Partial<FullOrder> = {}) =>
   fullOrder({ id, placedAt: new Date(2026, 11, day), ...overrides });

const recorded = (
   id: string,
   recordedAt = NOW,
   overrides: Partial<FullOrder> = {},
) => pending(id, 1, { status: 'RECORDED', recordedAt, ...overrides });

/** Its items all have a parcel, so there's nothing left to do. */
const sent = (id: string, overrides: Partial<FullOrder> = {}) =>
   recorded(id, YESTERDAY, { fulfillment: shipping('SHIPPED'), ...overrides });

/** Recorded yesterday, and some items have no parcel. */
const unsent = (id: string, overrides: Partial<FullOrder> = {}) =>
   recorded(id, YESTERDAY, {
      trackedOrder: {
         id: 'tracked',
         channelId: 'channel',
         externalId: 'external',
         orderId: id,
         sourceUpdatedAt: NOW,
         until: null,
         window: null,
         createdAt: NOW,
         updatedAt: NOW,
      },
      ...overrides,
   });

/** The buyer cancelled one of the two charged items. */
const refundNeeded = {
   positions: [item('mug', { chargedQuantity: 2, sourceQuantity: 1 })],
};

const openFailure = (id: string): OpenFailure => ({
   ...failure(),
   id,
   channel: { type: 'ALLEGRO', name: 'main', retryWindow: 0 },
   orderId: null,
   isRecorded: false,
});

type Answer = [
   worklist: Array<FullOrder>,
   attention?: { toRefund?: Array<FullOrder>; failures?: Array<OpenFailure> },
];

function answerWith(...[worklist, attention]: Answer) {
   vi.mocked(fetchWorklist).mockResolvedValueOnce(worklist);
   vi.mocked(fetchAttention).mockResolvedValueOnce({
      toRefund: [],
      failures: [],
      ...attention,
   });
}

const load = (...answer: Answer) => {
   answerWith(...answer);

   return loadWorkList();
};

/** Loads an answer that arrives only after the change. */
async function loadDuring(
   makeChange: () => Promise<void> | void,
   ...[worklist, attention]: Answer
) {
   const answer = Promise.withResolvers<Array<FullOrder>>();

   answerWith([], attention);
   vi.mocked(fetchWorklist).mockReset().mockReturnValueOnce(answer.promise);

   const loading = loadWorkList();

   await makeChange();
   answer.resolve(worklist);
   await loading;
}

const change = (...orders: Array<FullOrder>) =>
   changeOrders(() => Promise.resolve(orders));

const lists = () => useWorkListStore.getState().workList;
const statusOf = (id: string) =>
   useOrdersStore.getState().orders[id].original.status;

beforeEach(() => {
   vi.useFakeTimers({ toFake: ['Date'], now: NOW });
   vi.resetAllMocks();
   useOrdersStore.setState({ orders: {} });
   useWorkListStore.setState({ workList: null });
});

afterEach(() => {
   vi.useRealTimers();
});

describe('an answer', () => {
   it('asks for what was finished since the start of today', async () => {
      await load([]);

      expect(fetchWorklist).toHaveBeenCalledWith(new Date(2026, 11, 24));
      expect(lists()).toEqual({ orderIds: [], toRefundIds: [], failures: [] });
   });

   it('takes orders off that it no longer has', async () => {
      await load([pending('a'), pending('b')], { toRefund: [sent('c')] });
      await load([pending('b')]);

      expect(lists()).toMatchObject({ orderIds: ['b'], toRefundIds: [] });
   });

   it('adds new orders after the last pending one', async () => {
      await load([pending('b', 2), pending('a', 1), recorded('done')]);
      await load([
         recorded('done'),
         pending('late', 5),
         pending('early', 4),
         pending('b', 2),
         recorded('a'),
      ]);

      expect(lists()?.orderIds).toEqual(['a', 'b', 'early', 'late', 'done']);
   });

   it('keeps the places of the orders to refund', async () => {
      await load([], { toRefund: [sent('a'), sent('b')] });
      await load([], { toRefund: [sent('new'), sent('b'), sent('a')] });

      expect(lists()?.toRefundIds).toEqual(['a', 'b', 'new']);
   });

   it('is asked for once by two pages that open at the same time', async () => {
      answerWith([pending('a')]);

      const both = [loadWorkList(), loadWorkList()];

      await Promise.all(both);

      expect(fetchWorklist).toHaveBeenCalledTimes(1);
      expect(fetchAttention).toHaveBeenCalledTimes(1);
      expect(lists()?.orderIds).toEqual(['a']);

      await load([pending('b')]);

      expect(lists()?.orderIds).toEqual(['b']);
   });

   it.each([
      ['worklist', fetchWorklist],
      ['attention', fetchAttention],
   ])('changes nothing when the %s fails', async (_, failing) => {
      await load([pending('a')], { failures: [openFailure('failure')] });

      const before = lists();

      answerWith([recorded('a')]);
      vi.mocked(failing).mockReset().mockRejectedValueOnce(new Error('No.'));

      await expect(loadWorkList()).rejects.toThrow('No.');
      expect(lists()).toBe(before);
      expect(statusOf('a')).toBe('PENDING');
   });
});

/** A page's load that is running until its worklist arrives. */
function openPage() {
   const { promise, resolve, reject } =
      Promise.withResolvers<Array<FullOrder>>();

   answerWith([]);
   vi.mocked(fetchWorklist).mockReset().mockReturnValueOnce(promise);

   return { loading: loadWorkList(), arrive: resolve, fail: reject };
}

const expectRequests = (count: number) => {
   expect(fetchWorklist).toHaveBeenCalledTimes(count);
   expect(fetchAttention).toHaveBeenCalledTimes(count);
};

describe('a load that has to show what just happened', () => {
   it('starts at once when no other is running', async () => {
      answerWith([pending('a')]);

      const reloading = reloadWorkList();

      expectRequests(1);
      await reloading;
      expect(lists()?.orderIds).toEqual(['a']);
   });

   it('starts once the running one is over, and is shared', async () => {
      const page = openPage();
      const reloading = [reloadWorkList(), reloadWorkList()];

      answerWith([pending('a'), pending('pulled', 2)]);
      await setImmediate();
      expectRequests(1);

      page.arrive([pending('a')]);
      await page.loading;
      await Promise.all(reloading);

      expectRequests(2);
      expect(lists()?.orderIds).toEqual(['a', 'pulled']);
   });

   it('starts also when the running one fails', async () => {
      const page = openPage();
      const reloading = reloadWorkList();

      answerWith([pending('a')]);
      page.fail(new Error('No.'));

      await expect(page.loading).rejects.toThrow('No.');
      await reloading;
      expect(lists()?.orderIds).toEqual(['a']);
   });

   it('waits for an earlier one like it that has started', async () => {
      const page = openPage();
      const first = reloadWorkList();
      const answer = Promise.withResolvers<Array<FullOrder>>();

      answerWith([]);
      vi.mocked(fetchWorklist).mockReset().mockReturnValueOnce(answer.promise);
      page.arrive([]);
      await page.loading;
      // The first one is running now, so a second one can't share it.
      await setImmediate();
      expect(fetchWorklist).toHaveBeenCalledTimes(1);

      const second = reloadWorkList();

      answerWith([pending('a'), pending('new', 2)]);
      answer.resolve([pending('a')]);
      await first;
      await second;

      expect(fetchWorklist).toHaveBeenCalledTimes(2);
      expect(lists()?.orderIds).toEqual(['a', 'new']);
   });
});

describe('an order changed here', () => {
   it('keeps its place once it is recorded', async () => {
      await load([pending('a', 1), pending('b', 2)]);
      await change(recorded('a'));

      expect(statusOf('a')).toBe('RECORDED');
      expect(lists()?.orderIds).toEqual(['a', 'b']);
   });

   it('gets onto the worklist when it is restored', async () => {
      await load([pending('a', 1), recorded('done')]);
      await change(pending('restored', 2));

      expect(lists()).toMatchObject({
         orderIds: ['a', 'restored', 'done'],
         toRefundIds: [],
      });
   });

   it('gets onto the list of refunds, the worklist or both', async () => {
      await load([]);
      await change(
         sent('refund', refundNeeded),
         unsent('both', refundNeeded),
         unsent('send'),
         sent('neither'),
      );

      expect(lists()?.orderIds.toSorted()).toEqual(['both', 'send']);
      expect(lists()?.toRefundIds).toEqual(['refund', 'both']);
   });

   it('stays with nothing left to do, until the next load', async () => {
      await load([unsent('a'), pending('b')]);

      const before = lists()?.orderIds;

      await change(sent('a'));
      expect(lists()?.orderIds).toEqual(before);

      await load([pending('b')]);
      expect(lists()?.orderIds).toEqual(['b']);
   });

   it('leaves lists that nobody has loaded alone', async () => {
      await change(pending('a'));

      expect(lists()).toBeNull();
   });
});

describe('a change while an answer is on its way', () => {
   it('wins over the answer', async () => {
      await load([pending('a', 1), pending('b', 2)]);

      await loadDuring(
         () => change(recorded('a')),
         [pending('a', 1), pending('b', 2, { total: 1 })],
      );

      expect(statusOf('a')).toBe('RECORDED');
      expect(useOrdersStore.getState().orders.b.original.total).toBe(1);
      expect(lists()?.orderIds).toEqual(['a', 'b']);
   });

   it.each([
      ['the first', () => Promise.resolve()],
      ['a later', () => load([pending('a')])],
   ])('puts the order on its lists during %s load', async (_, before) => {
      await before();

      await loadDuring(
         () => change(pending('restored', 2), sent('refund', refundNeeded)),
         [pending('a')],
      );

      expect(lists()).toMatchObject({
         orderIds: ['a', 'restored'],
         toRefundIds: ['refund'],
      });
   });

   it('keeps the place of an order with nothing left to do', async () => {
      await load([unsent('a')]);

      await loadDuring(() => change(sent('a')), []);

      expect(lists()?.orderIds).toEqual(['a']);
   });

   it('keeps a dismissed failure off the list', async () => {
      const failures = [openFailure('failure'), openFailure('other')];

      await load([], { failures });

      await loadDuring(() => showDismissal('failure'), [], { failures });

      expect(lists()?.failures).toMatchObject([{ id: 'other' }]);
   });
});

/** The worklist and the history page's orders, asked for and answered in the given orders. */
async function loadBoth({
   askedFirst,
   arrivesFirst,
   worklist,
   history,
}: {
   askedFirst: 'worklist' | 'history';
   arrivesFirst: 'worklist' | 'history';
   worklist: Array<FullOrder>;
   history: Array<FullOrder>;
}) {
   const answers = {
      worklist: Promise.withResolvers<Array<FullOrder>>(),
      history: Promise.withResolvers<Array<FullOrder>>(),
   };
   const ask = {
      worklist: () => {
         answerWith([]);
         vi.mocked(fetchWorklist)
            .mockReset()
            .mockReturnValueOnce(answers.worklist.promise);

         return loadWorkList();
      },
      history: () => loadOrders(() => answers.history.promise),
   };
   const later = { worklist: 'history', history: 'worklist' } as const;
   const loading = {
      [askedFirst]: ask[askedFirst](),
      [later[askedFirst]]: ask[later[askedFirst]](),
   };

   for (const name of [arrivesFirst, later[arrivesFirst]]) {
      answers[name].resolve({ worklist, history }[name]);
      await loading[name];
   }
}

describe('the history loaded while the list is loading', () => {
   const arrivals = ['worklist', 'history'] as const;

   it.each(arrivals)(
      'doesn’t keep an order on the list, with the %s first',
      async (arrivesFirst) => {
         await load([pending('x'), pending('a')]);
         await loadBoth({
            askedFirst: 'worklist',
            arrivesFirst,
            worklist: [pending('a')],
            history: [sent('x')],
         });

         expect(lists()?.orderIds).toEqual(['a']);
         expect(statusOf('x')).toBe('RECORDED');
      },
   );

   it.each(
      arrivals.flatMap((askedFirst) =>
         arrivals.map((arrivesFirst) => ({ askedFirst, arrivesFirst })),
      ),
   )(
      'gives way to the load asked for later: $askedFirst asked, $arrivesFirst arrives first',
      async ({ askedFirst, arrivesFirst }) => {
         await load([pending('x', 1, { total: 0 })]);
         await loadBoth({
            askedFirst,
            arrivesFirst,
            worklist: [pending('x', 1, { total: 1 })],
            history: [pending('x', 1, { total: 2 })],
         });

         expect(useOrdersStore.getState().orders.x.original.total).toBe(
            askedFirst === 'worklist' ? 2 : 1,
         );
         expect(lists()?.orderIds).toEqual(['x']);
      },
   );
});

it('takes a dismissed failure off the list and off its order', async () => {
   await load([pending('a', 1, { importFailure: failure() }), pending('b')], {
      failures: [openFailure('failure'), openFailure('other')],
   });
   showDismissal('failure');

   const { orders } = useOrdersStore.getState();

   expect(lists()?.failures).toMatchObject([{ id: 'other' }]);
   expect(orders.a.original.importFailure?.dismissedAt).toEqual(NOW);
   expect(orders.b.original.importFailure).toBeNull();
});
