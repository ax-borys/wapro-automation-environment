import {
   isPositionHandedOver,
   orderTotalOf,
   refundableQuantity,
   returnableQuantity,
} from './returns';

const parcel = (positionId: string, markedAt: Date | null = null) => ({
   positions: [{ id: positionId }],
   trackingNumbers: [{ markedAt }],
});

describe('isPositionHandedOver()', () => {
   it('follows valid shipments that hold the position', () => {
      const facts = { fulfillment: null, shipments: [parcel('mug')] };

      expect(isPositionHandedOver(facts, 'mug')).toBe(true);
      expect(isPositionHandedOver(facts, 'spoon')).toBe(false);
   });

   it('ignores a shipment whose numbers are all marked', () => {
      const shipments = [parcel('mug', new Date())];

      expect(
         isPositionHandedOver({ fulfillment: null, shipments }, 'mug'),
      ).toBe(false);
   });

   it('is true for everything delivered without a parcel', () => {
      const fulfillment = { deliveredAt: new Date() };

      expect(isPositionHandedOver({ fulfillment, shipments: [] }, 'mug')).toBe(
         true,
      );
   });
});

describe('quantities', () => {
   it('leaves out removed and returned items', () => {
      const position = {
         quantity: 5,
         removedQuantity: 1,
         returns: [{ quantity: 1 }, { quantity: 2 }],
      };

      expect(refundableQuantity(position)).toBe(4);
      expect(returnableQuantity(position)).toBe(1);
   });

   it('leaves removed items out of the total', () => {
      expect(
         orderTotalOf([
            { quantity: 3, removedQuantity: 1, unitPrice: 1800 },
            { quantity: 1, removedQuantity: 0, unitPrice: 999 },
         ]),
      ).toBe(4599);
   });
});
