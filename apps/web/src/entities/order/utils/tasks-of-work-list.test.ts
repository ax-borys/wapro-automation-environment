import type { FullOrder, Task } from '@wae/contract';
import { useOffersStore } from '@/entities/offer/offer.store';
import { linkOffer } from '@/entities/offer/load-offers';
import type { OpenFailure } from '../api/orders';
import { fetchAttention, fetchWorklist } from '../api/orders';
import { changeOrders } from '../load-orders';
import { loadWorkList } from '../load-work-list';
import { useOrdersStore } from '../orders.store';
import { showDismissal } from '../show-dismissal';
import { useWorkListStore } from '../work-list.store';
import { failure, fullOrder, item, product, shipping } from './fixtures';
import { tasksOfWorkList } from './tasks-of-work-list';

vi.mock('../api/orders');
vi.mock('@/entities/offer/api');

const NOW = new Date('2026-12-24T12:00:00Z');
/** The day of December that something happened. */
const day = (date: number) => new Date(Date.UTC(2026, 11, date, 9));

const waiting = (id: string, overrides: Partial<FullOrder> = {}) =>
   fullOrder({ id, ...overrides });

const tracked = (orderId: string): FullOrder['trackedOrder'] => ({
   id: 'tracked',
   channelId: 'channel',
   externalId: 'external',
   orderId,
   sourceUpdatedAt: NOW,
   until: null,
   window: null,
   createdAt: NOW,
   updatedAt: NOW,
});

/** Recorded and tracked, with both mugs still to send. */
const recorded = (id: string, overrides: Partial<FullOrder> = {}) =>
   fullOrder({
      id,
      status: 'RECORDED',
      recordedAt: NOW,
      positions: [item('mug', { chargedQuantity: 2 })],
      trackedOrder: tracked(id),
      ...overrides,
   });

/** The buyer cancelled one of the two recorded mugs. */
const oneCancelled = {
   positions: [item('mug', { chargedQuantity: 2, sourceQuantity: 1 })],
};

const openFailure = (overrides: Partial<OpenFailure> = {}): OpenFailure => ({
   ...failure(),
   channel: { type: 'ALLEGRO', name: 'main', retryWindow: 0 },
   orderId: null,
   isRecorded: false,
   ...overrides,
});

function load(
   worklist: Array<FullOrder>,
   attention: {
      toRefund?: Array<FullOrder>;
      failures?: Array<OpenFailure>;
   } = {},
) {
   vi.mocked(fetchWorklist).mockResolvedValueOnce(worklist);
   vi.mocked(fetchAttention).mockResolvedValueOnce({
      toRefund: [],
      failures: [],
      ...attention,
   });

   return loadWorkList();
}

const tasks = (): Array<Task> => {
   const { workList } = useWorkListStore.getState();

   if (!workList) {
      throw new Error('The work list isn’t loaded.');
   }

   return tasksOfWorkList(workList, useOrdersStore.getState().orders, NOW);
};

const counts = () => {
   const kinds = tasks().map(({ kind }) => kind);

   return Object.fromEntries(
      [...new Set(kinds)].map((kind) => [
         kind,
         kinds.filter((other) => other === kind).length,
      ]),
   );
};

beforeEach(() => {
   vi.useFakeTimers({ toFake: ['Date'], now: NOW });
   vi.resetAllMocks();
   useOrdersStore.setState({ orders: {} });
   useOffersStore.setState({ offers: null });
   useWorkListStore.setState({ workList: null });
});

afterEach(() => {
   vi.useRealTimers();
});

describe('the tasks after a change made here', () => {
   afterEach(() => {
      // Only what load() asked for.
      expect(fetchWorklist).toHaveBeenCalledTimes(1);
      expect(fetchAttention).toHaveBeenCalledTimes(1);
   });

   it('have one receipt less, and as many orders to send, once it’s recorded', async () => {
      await load(
         Array.from({ length: 10 }, (_, i) =>
            waiting(`order-${i}`, { trackedOrder: tracked(`order-${i}`) }),
         ),
      );
      expect(counts()).toEqual({ receipt: 10, send: 10 });

      await changeOrders(() => Promise.resolve([recorded('order-3')]));
      expect(counts()).toEqual({ receipt: 9, send: 10 });
   });

   it('have no missing link once the offer is linked', async () => {
      await load([waiting('order', { positions: [item('mug', {}, [])] })]);
      expect(counts()).toEqual({ unlinked: 1, receipt: 1 });

      await linkOffer('offer-mug', [{ ...product('mug'), quantity: 1 }]);
      expect(counts()).toEqual({ receipt: 1 });
   });

   it('have no failure once it’s dismissed', async () => {
      await load([waiting('order', { importFailure: failure() })], {
         failures: [openFailure({ orderId: 'order' })],
      });
      expect(counts()).toEqual({ failure: 1, receipt: 1 });

      showDismissal('failure');
      expect(counts()).toEqual({ receipt: 1 });
   });
});

it('has exactly what still has to be done, what waits longest first', async () => {
   const both = recorded('both', {
      ...oneCancelled,
      placedAt: day(12),
      sourceCancelledAt: day(14),
   });
   const toRefund = recorded('refund', {
      ...oneCancelled,
      fulfillment: shipping('SHIPPED'),
      sourceCancelledAt: day(13),
   });
   const refunded = { ...toRefund, id: 'refunded' };

   await load(
      [
         waiting('receipt', { placedAt: day(18) }),
         waiting('invoice', {
            placedAt: day(17),
            requiredDocumentType: 'INVOICE',
         }),
         waiting('unlinked', {
            placedAt: day(16),
            positions: [item('spoon', {}, [])],
         }),
         recorded('send', { placedAt: day(15) }),
         both,
      ],
      {
         toRefund: [both, toRefund, refunded],
         failures: [openFailure({ createdAt: day(19) })],
      },
   );
   expect(counts()).toMatchObject({ refund: 3 });

   await changeOrders(() =>
      Promise.resolve([
         {
            ...refunded,
            status: 'PARTIALLY_REFUNDED',
            refunds: [
               {
                  id: 'refund',
                  orderId: 'refunded',
                  positionId: 'mug',
                  quantity: 1,
                  amount: 2000,
                  createdAt: NOW,
                  updatedAt: NOW,
               },
            ],
         },
      ]),
   );

   expect(useWorkListStore.getState().workList?.toRefundIds).toContain(
      'refunded',
   );
   expect(tasks().map(({ kind, id }) => [kind, id])).toEqual([
      ['send', 'both'],
      ['refund', 'refund'],
      ['refund', 'both'],
      ['send', 'send'],
      ['unlinked', 'unlinked'],
      ['receipt', 'unlinked'],
      ['invoice', 'invoice'],
      ['receipt', 'receipt'],
      ['failure', 'failure'],
   ]);
});
