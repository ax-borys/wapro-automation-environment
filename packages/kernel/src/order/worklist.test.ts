import type { FullOrder } from '@wae/contract';
import { isOnWorklist } from '../index';
import {
   CHANGED_AT,
   NOW,
   pendingOrder,
   RECORDED_AT,
   recordedOrder,
   shipping,
   tracked,
} from './fixtures';

/** After the fixture's orders were recorded. */
const TODAY = new Date('2026-12-23T00:00:00Z');

const isListed = (order: FullOrder) => isOnWorklist(order, TODAY, NOW);

const recorded = (
   status: Parameters<typeof shipping>[0],
   overrides: Partial<FullOrder> = {},
) => recordedOrder({ fulfillment: shipping(status), ...overrides });

describe('isOnWorklist()', () => {
   it('has every pending order', () => {
      expect(
         isListed(pendingOrder({ trackedOrder: null, fulfillment: null })),
      ).toBe(true);
   });

   it.each(['PENDING', 'READY', 'SUSPENDED', 'PARTIALLY_SHIPPED'] as const)(
      'has a recorded order whose shipping is %s',
      (status) => {
         expect(isListed(recorded(status))).toBe(true);
      },
   );

   it.each(['SHIPPED', 'DELIVERED', 'CANCELLED', 'RETURNED'] as const)(
      'leaves out a recorded order whose shipping is %s',
      (status) => {
         expect(isListed(recorded(status))).toBe(false);
      },
   );

   it.each([null, tracked(NOW)])(
      'leaves out an unsent order that is no longer tracked',
      (trackedOrder) => {
         expect(isListed(recorded('READY', { trackedOrder }))).toBe(false);
      },
   );

   it('has what was recorded or cancelled since the moment', () => {
      const cancelled = pendingOrder({
         status: 'CANCELLED',
         cancelledAt: CHANGED_AT,
         fulfillment: shipping('CANCELLED'),
      });

      expect(isOnWorklist(recorded('SHIPPED'), RECORDED_AT, NOW)).toBe(true);
      expect(isOnWorklist(cancelled, CHANGED_AT, NOW)).toBe(true);
      expect(isListed(cancelled)).toBe(false);
   });
});
