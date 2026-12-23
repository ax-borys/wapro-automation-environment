import { leftQuantity } from './parcels';
import { orderTotalOf } from './returns';

describe('quantities', () => {
   it('leaves out removed items', () => {
      const position = { quantity: 5, removedQuantity: 1 };

      expect(leftQuantity(position)).toBe(4);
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
