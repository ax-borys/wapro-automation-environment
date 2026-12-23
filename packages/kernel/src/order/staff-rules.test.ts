import {
   canChangeShipping,
   deliveryProblem,
   markingProblem,
   maxReturnedQuantity,
} from './staff-rules';

const parcel = (markedAt: Date | null = null) => ({
   id: 'parcel',
   items: [{ positionId: 'mug', channelQuantity: null, staffQuantity: null }],
   trackingNumbers: [{ markedAt }],
});

const mug = {
   id: 'mug',
   kind: 'PRODUCT' as const,
   quantity: 5,
   removedQuantity: 1,
   returnedQuantity: 2,
};

const order = {
   status: 'PENDING' as const,
   fulfillment: { deliveredAt: null },
   positions: [mug],
   shipments: [],
};

const gone = { ...mug, removedQuantity: 5, returnedQuantity: 0 };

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
      expect(canChangeShipping({ ...order, fulfillment: null })).toBe(false);
      expect(canChangeShipping({ ...order, positions: [gone] })).toBe(false);
   });

   it('is true for refunded items staff still send', () => {
      expect(canChangeShipping({ ...order, status: 'REFUNDED' })).toBe(true);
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
   expect(deliveryProblem({ ...order, positions: [gone] })).toContain(
      'no items left',
   );
});

it('says why a delivery by hand cannot be cleared', () => {
   const delivered = { ...order, fulfillment: { deliveredAt: new Date() } };
   const kept = [{ ...mug, returnedQuantity: 0 }];

   expect(deliveryProblem({ ...delivered, positions: kept })).toBeNull();
   expect(deliveryProblem(delivered)).toContain('Undo their return');
});

it('says why tracking numbers cannot be marked', () => {
   const kept = { ...order, positions: [{ ...mug, returnedQuantity: 0 }] };

   expect(markingProblem(kept, parcel())).toBeNull();
   expect(markingProblem(order, parcel())).toContain('returned');
   expect(markingProblem({ ...kept, status: 'CANCELLED' }, parcel())).toContain(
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
