import type { FullOrder } from '@wae/contract';
import { isOnWorklist, isRefundNeeded } from '@wae/kernel';
import { startOfDay } from 'date-fns';
import { create } from 'zustand';
import { createLatest } from '@/lib/latest';
import type { OpenFailure } from './api/orders';
import { useOrdersStore } from './orders.store';
import type { OrderModel } from './types';
import { mergeOrders } from './utils/sort-orders';

type OrderId = OrderModel['id'];

export type WorkList = {
   /** Orders to work through, in display order. */
   orderIds: Array<OrderId>;
   /** Orders whose refund staff have to confirm. One can be on both lists. */
   toRefundIds: Array<OrderId>;
   /** The ones staff haven't dismissed. */
   failures: Array<OpenFailure>;
};

type WorkListStore = {
   /** null = not loaded yet. The orders themselves are in the orders store. */
   workList: WorkList | null;
   /** When the list was asked for. null = not loaded yet. */
   loadedAt: Date | null;
   /** Shows an answer, but orders changed here since then by the rules. */
   setWorkList: (
      answer: WorkList,
      changedIds: Array<OrderId>,
      loadedAt: Date,
   ) => void;
   /** Puts changed orders on the lists they now belong to. None goes. */
   addChanged: (ids: Array<OrderId>) => void;
   removeFailure: (id: OpenFailure['id']) => void;
};

/** The failures staff dismissed here. */
export const dismissedFailures = createLatest<true>();

/** Orders recorded or cancelled since then stay on the worklist. */
export const finishedSince = () => startOfDay(new Date());

const NOTHING: WorkList = { orderIds: [], toRefundIds: [], failures: [] };

/**
 * The lists after an answer. An order changed here isn't as the answer has it: it
 * stays on the lists that have it, and gets onto those it belongs to.
 */
function settle(
   current: WorkList,
   answer: WorkList,
   changedIds: Array<OrderId>,
): WorkList {
   const { orders } = useOrdersStore.getState();
   const changed = new Set(changedIds);
   const listed = (
      list: 'orderIds' | 'toRefundIds',
      isListed: (order: FullOrder) => boolean,
   ) => [
      ...answer[list].filter((id) => !changed.has(id)),
      ...changedIds.filter(
         (id) => current[list].includes(id) || isListed(orders[id].original),
      ),
   ];

   const since = finishedSince();
   const orderIds = listed('orderIds', (order) => isOnWorklist(order, since));
   const toRefundIds = listed('toRefundIds', isRefundNeeded);

   return {
      orderIds: mergeOrders(
         current.orderIds,
         orderIds.map((id) => orders[id]),
      ).map(({ id }) => id),
      toRefundIds: [
         ...current.toRefundIds.filter((id) => toRefundIds.includes(id)),
         ...toRefundIds.filter((id) => !current.toRefundIds.includes(id)),
      ],
      failures: answer.failures,
   };
}

export const useWorkListStore = create<WorkListStore>()((set) => ({
   workList: null,
   loadedAt: null,
   setWorkList: (answer, changedIds, loadedAt) =>
      set(({ workList }) => ({
         workList: settle(workList ?? NOTHING, answer, changedIds),
         loadedAt,
      })),
   addChanged: (ids) =>
      set(({ workList }) => ({
         workList: workList && settle(workList, workList, ids),
      })),
   removeFailure: (id) => {
      dismissedFailures.change(id, true);
      set(({ workList }) => ({
         workList: workList && {
            ...workList,
            failures: workList.failures.filter((failure) => failure.id !== id),
         },
      }));
   },
}));
