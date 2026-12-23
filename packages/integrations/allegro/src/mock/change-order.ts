import * as v from 'valibot';
import { invalidReference } from '../error';
import { mockOrders } from './allegro';
import type { MockOrder } from './orders';
import { buildOrder, newParcel, pln, totalOf } from './orders';

/** What the test page can do to an order, as the buyer or on allegro.pl. */
export const MOCK_CHANGES = [
   'CANCEL_BY_BUYER',
   'CANCEL_BY_SELLER',
   'TAKE_BACK_CANCELLATION',
   'REMOVE_ONE_ITEM',
   'REMOVE_ALL_ITEMS',
   'ADD_PARCEL',
   'ADD_PARCEL_WITH_ONE_ITEM',
   'REMOVE_PARCEL',
   'SUSPEND',
   'PREPARE',
   'BREAK',
   'REPAIR',
] as const;

export type MockChange = (typeof MOCK_CHANGES)[number];

export const changeMockOrderInputSchema = v.object({
   externalId: v.string(),
   change: v.picklist(MOCK_CHANGES),
});

/** What the test page shows. */
export type MockOrderSummary = {
   externalId: string;
   buyer: string;
   status: string;
   fulfillmentStatus: string;
   items: Array<{ title: string; quantity: number }>;
   parcels: Array<string>;
   isBroken: boolean;
   updatedAt: string;
};

const isBroken = ({ order }: MockOrder) =>
   order.summary.totalToPay.amount !== pln(totalOf(order)).amount;

const summaryOf = (mock: MockOrder): MockOrderSummary => ({
   externalId: mock.order.id,
   buyer: `${mock.order.buyer.firstName} ${mock.order.buyer.lastName}`,
   status: mock.order.status,
   fulfillmentStatus: mock.order.fulfillment.status,
   items: mock.order.lineItems.map(({ offer, quantity }) => ({
      title: offer.name,
      quantity,
   })),
   parcels: mock.shipments.map((s) => s.waybill ?? s.id),
   isBroken: isBroken(mock),
   updatedAt: mock.order.updatedAt,
});

/** Newest first. */
export const getMockOrders = (): Array<MockOrderSummary> =>
   [...mockOrders.values()]
      .map((mock) => summaryOf(mock))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

/** A new order, ready to be processed. */
export function addMockOrder(): MockOrderSummary {
   const mock = buildOrder(mockOrders.size + 1, new Date());

   mock.order.status = 'READY_FOR_PROCESSING';
   mock.order.fulfillment.status = 'NEW';
   mock.shipments = [];
   mockOrders.set(mock.order.id, mock);

   return summaryOf(mock);
}

/** Takes one piece off the last line, and the line with its last piece. */
function removeOneItem({ order }: MockOrder) {
   const last = order.lineItems.at(-1);

   if (!last) {
      return;
   }

   if (last.quantity > 1) {
      last.quantity -= 1;
   } else {
      order.lineItems.pop();
   }
}

/** Like the real one: updatedAt changes only with the order's own status. */
function apply(mock: MockOrder, change: MockChange) {
   const { order } = mock;
   const wasBroken = isBroken(mock);

   switch (change) {
      case 'CANCEL_BY_BUYER':
         order.status = 'CANCELLED';
         order.updatedAt = new Date().toISOString();
         break;
      case 'CANCEL_BY_SELLER':
         order.fulfillment.status = 'CANCELLED';
         break;
      case 'TAKE_BACK_CANCELLATION':
         order.fulfillment.status = 'NEW';
         break;
      case 'REMOVE_ONE_ITEM':
         removeOneItem(mock);
         break;
      case 'REMOVE_ALL_ITEMS':
         // Kept with nothing left, because an order without lines is refused.
         for (const item of order.lineItems) {
            item.quantity = 0;
         }
         break;
      case 'ADD_PARCEL':
         mock.shipments.push(newParcel(order.lineItems));
         order.fulfillment.status = 'SENT';
         break;
      case 'ADD_PARCEL_WITH_ONE_ITEM':
         mock.shipments.push(newParcel(order.lineItems.slice(0, 1)));
         order.fulfillment.status = 'SENT';
         break;
      case 'REMOVE_PARCEL':
         mock.shipments.pop();
         break;
      case 'SUSPEND':
         order.fulfillment.status = 'SUSPENDED';
         break;
      case 'PREPARE':
         order.fulfillment.status = 'PROCESSING';
         break;
      case 'BREAK':
      case 'REPAIR':
         break;
   }

   // E.g. a paid extra service: only in Allegro's total, so checks fail.
   const extra =
      change === 'BREAK' || (wasBroken && change !== 'REPAIR') ? 500 : 0;

   order.summary.totalToPay = pln(totalOf(order) + extra);
}

export function changeMockOrder({
   externalId,
   change,
}: v.InferOutput<typeof changeMockOrderInputSchema>): MockOrderSummary {
   const mock = mockOrders.get(externalId);

   if (!mock) {
      throw invalidReference(`There is no mock order #${externalId}`);
   }

   apply(mock, change);

   return summaryOf(mock);
}
