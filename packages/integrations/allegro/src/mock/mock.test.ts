import { parseChannelOrders } from '@wae/kernel';
import { beforeEach, describe, expect, it } from 'vitest';
import * as v from 'valibot';
import { mapOrder } from '../order/mappers/map-order';
import { rawOrderSchema } from '../order/schema';
import { fetchOrders, fetchShipments, setFulfillment } from './allegro';
import type { MockChange } from './index';
import { addMockOrder, changeMockOrder, getMockOrders } from './index';

const auth = { accessToken: 'mock', userAgent: 'mock' };

/** All mock orders, through the same checks as real ones. */
async function pullAll() {
   const orders = await fetchOrders(auth, {
      statuses: ['READY_FOR_PROCESSING', 'CANCELLED'],
      updatedSince: new Date(0),
   });

   return parseChannelOrders(
      await Promise.all(
         orders.map(async (order) =>
            mapOrder(
               v.parse(rawOrderSchema, order),
               await fetchShipments(auth, order.id),
               new Map(),
            ),
         ),
      ),
   );
}

const countOf = (items: Array<{ quantity: number }>) =>
   items.reduce((sum, item) => sum + item.quantity, 0);

describe('the Allegro mock', () => {
   let externalId = '';
   beforeEach(() => {
      ({ externalId } = addMockOrder());
   });

   const change = (name: MockChange) =>
      changeMockOrder({ externalId, change: name });
   const pulled = async () => {
      const { orders, failures } = await pullAll();

      return (
         orders.find((o) => o.externalId === externalId) ??
         failures.find((f) => f.externalId === externalId)
      );
   };

   it('starts with orders that pass every check', async () => {
      const { orders, failures } = await pullAll();

      expect(failures).toEqual([]);
      expect(orders).toHaveLength(getMockOrders().length);
   });

   it('changes an order the way Allegro would', async () => {
      const before = countOf(change('PREPARE').items);

      expect(await pulled()).toMatchObject({ fulfillmentStatus: 'PREPARING' });
      expect(countOf(change('REMOVE_ONE_ITEM').items)).toBe(before - 1);

      change('ADD_PARCEL');
      expect(await pulled()).toMatchObject({
         fulfillmentStatus: null,
         shipments: [{ externalId: expect.any(String) }],
      });

      change('REMOVE_PARCEL');
      expect(await pulled()).toMatchObject({ shipments: [] });

      change('CANCEL_BY_SELLER');
      expect(await pulled()).toMatchObject({ fulfillmentStatus: 'CANCELLED' });
      change('TAKE_BACK_CANCELLATION');
      expect(await pulled()).toMatchObject({ fulfillmentStatus: 'PENDING' });

      change('REMOVE_ALL_ITEMS');
      expect(await pulled()).toMatchObject({ cancelledAt: expect.any(Date) });
   });

   it('fails the checks from BREAK until REPAIR', async () => {
      expect(change('BREAK').isBroken).toBe(true);
      expect(change('SUSPEND').isBroken).toBe(true);
      expect(await pulled()).toHaveProperty('reason');
      expect(change('REPAIR').isBroken).toBe(false);
      expect(await pulled()).toHaveProperty('positions');
   });

   it('takes the shipping status WAE sends', async () => {
      await setFulfillment(auth, externalId, 'READY_FOR_SHIPMENT');
      expect(await pulled()).toMatchObject({ fulfillmentStatus: 'READY' });

      await expect(setFulfillment(auth, 'unknown', 'NEW')).rejects.toThrow(
         'There is no such mock order.',
      );
   });

   it('changes the date only when the buyer cancels', () => {
      const { updatedAt } = change('PREPARE');

      expect(change('SUSPEND').updatedAt).toBe(updatedAt);
      expect(change('CANCEL_BY_BUYER').status).toBe('CANCELLED');
   });
});
