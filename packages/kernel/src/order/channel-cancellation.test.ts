import { canChannelRestore } from './channel-cancellation';

const cancelledAt = new Date('2026-12-20T10:00:00Z');
const at = (seconds: number) =>
   new Date(cancelledAt.getTime() + seconds * 1000);
const byChannel = { cancelledAt, cancelledBy: 'CHANNEL' as const };

describe('canChannelRestore()', () => {
   it('is true until the window ends', () => {
      const channel = { cancellationWindow: 60 };

      expect(canChannelRestore(byChannel, channel, at(60))).toBe(true);
      expect(canChannelRestore(byChannel, channel, at(61))).toBe(false);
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
