import {
   canChangeShipping,
   deliveryProblem,
   markingProblem,
   maxReturnedQuantity,
   restorableQuantity,
} from './staff-rules';

const parcel = (markedAt: Date | null = null) => ({
   positions: [{ id: 'mug' }],
   trackingNumbers: [{ markedAt }],
});

const order = {
   status: 'PENDING' as const,
   fulfillment: { deliveredAt: null },
   shipments: [],
};

const mug = {
   id: 'mug',
   kind: 'PRODUCT' as const,
   quantity: 5,
   removedQuantity: 1,
   returnedQuantity: 2,
};

describe('canChangeShipping()', () => {
   it('is true until something is handed over', () => {
      const shipped = { ...order, shipments: [parcel()] };
      const marked = { ...order, shipments: [parcel(new Date())] };

      expect(canChangeShipping(order)).toBe(true);
      expect(canChangeShipping(marked)).toBe(true);
      expect(canChangeShipping(shipped)).toBe(false);
   });

   it('is false for orders that are over, or never shipped', () => {
      expect(canChangeShipping({ ...order, status: 'CANCELLED' })).toBe(false);
      expect(canChangeShipping({ ...order, status: 'REFUNDED' })).toBe(false);
      expect(canChangeShipping({ ...order, fulfillment: null })).toBe(false);
   });
});

it('says why an order cannot be delivered by hand', () => {
   expect(deliveryProblem(order)).toBeNull();
   expect(deliveryProblem({ ...order, fulfillment: null })).toContain(
      'no shipping',
   );
   expect(deliveryProblem({ ...order, status: 'CANCELLED' })).toContain(
      'Restore it',
   );
   expect(deliveryProblem({ ...order, shipments: [parcel()] })).toContain(
      'valid shipment',
   );
});

it('says why tracking numbers cannot be marked', () => {
   const kept = { returnedQuantity: 0 };

   expect(markingProblem(order, [kept])).toBeNull();
   expect(markingProblem(order, [kept, mug])).toContain('returned');
   expect(markingProblem({ status: 'CANCELLED' }, [kept])).toContain(
      'cancelled',
   );
});

describe('maxReturnedQuantity()', () => {
   it('is what was handed over and not removed', () => {
      expect(maxReturnedQuantity({ ...order, shipments: [parcel()] }, mug)).toBe(
         4,
      );
   });

   it('only allows lowering when nothing is handed over', () => {
      expect(maxReturnedQuantity(order, mug)).toBe(2);
   });

   it('is nothing for a delivery', () => {
      expect(maxReturnedQuantity(order, { ...mug, kind: 'DELIVERY' })).toBe(0);
   });
});

it('restores what the channel removed, only before recording', () => {
   const position = { removedQuantity: 1, restoredQuantity: 2 };

   expect(restorableQuantity({ status: 'PENDING' }, position)).toBe(3);
   expect(restorableQuantity({ status: 'RECORDED' }, position)).toBe(0);
});
