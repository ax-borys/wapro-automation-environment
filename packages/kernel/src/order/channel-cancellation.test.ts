import {
   canChannelRestore,
   isCancelledAfterShipping,
} from './channel-cancellation';

const cancelledAt = new Date('2026-12-20T10:00:00Z');
const at = (seconds: number) =>
   new Date(cancelledAt.getTime() + seconds * 1000);
const byChannel = { cancelledAt, cancelledBy: 'CHANNEL' as const };

describe('canChannelRestore()', () => {
   it('is true until the window ends', () => {
      const channel = { cancellationWindow: 60 };

      expect(canChannelRestore(byChannel, channel, at(59))).toBe(true);
      expect(canChannelRestore(byChannel, channel, at(60))).toBe(false);
   });

   it('is always true when the window never ends', () => {
      const channel = { cancellationWindow: -1 };

      expect(canChannelRestore(byChannel, channel, at(1e9))).toBe(true);
   });

   it('is false without a window', () => {
      expect(
         canChannelRestore(byChannel, { cancellationWindow: 0 }, at(0)),
      ).toBe(false);
   });

   it('is false for what staff cancelled', () => {
      const byStaff = { cancelledAt, cancelledBy: 'STAFF' as const };

      expect(
         canChannelRestore(byStaff, { cancellationWindow: 60 }, at(0)),
      ).toBe(false);
   });
});

describe('isCancelledAfterShipping()', () => {
   const item = {
      kind: 'PRODUCT' as const,
      sourceQuantity: 0,
      restoredQuantity: 0,
   };
   const delivery = {
      kind: 'DELIVERY' as const,
      sourceQuantity: null,
      restoredQuantity: 0,
   };
   const shipped = {
      status: 'PENDING' as const,
      fulfillment: { deliveredAt: null },
      shipments: [
         {
            items: [
               { positionId: 'a', channelQuantity: null, staffQuantity: null },
            ],
            trackingNumbers: [{ markedAt: null }],
         },
      ],
      positions: [item, delivery],
   };

   it.each([
      ['shipped, nothing left', {}, true],
      ['not shipped', { shipments: [] }, false],
      ['recorded', { status: 'RECORDED' as const }, false],
      [
         'some items left',
         { positions: [item, { ...item, sourceQuantity: 1 }] },
         false,
      ],
      [
         'staff restored items',
         { positions: [{ ...item, restoredQuantity: 1 }] },
         false,
      ],
   ])('%s', (_, overrides, expected) => {
      expect(isCancelledAfterShipping({ ...shipped, ...overrides })).toBe(
         expected,
      );
   });
});
