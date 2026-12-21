import { canMoveFulfillment } from './fulfillment-moves';

describe('canMoveFulfillment()', () => {
   it.each([
      ['PENDING', 'PREPARING'],
      ['READY', 'DELIVERED'],
      ['SHIPPED', 'RETURNED'],
      ['DELIVERED', 'RETURNED'],
      ['READY', 'CANCELLED'],
   ] as const)('allows %s -> %s', (from, to) => {
      expect(canMoveFulfillment(from, to)).toBe(true);
   });

   it.each([
      ['SHIPPED', 'READY'],
      ['READY', 'READY'],
      ['DELIVERED', 'CANCELLED'],
      ['RETURNED', 'SHIPPED'],
      ['CANCELLED', 'READY'],
   ] as const)('refuses %s -> %s', (from, to) => {
      expect(canMoveFulfillment(from, to)).toBe(false);
   });
});
