import type { FullOrder } from '@wae/contract';
import { maxReturnedQuantity } from '@wae/kernel';
import type { PositionModel } from '../types';

/** Items that came back, or still can because the buyer has them. */
export const returnPositions = (order: FullOrder): Array<PositionModel> =>
   order.positions.filter(
      (position) => maxReturnedQuantity(order, position) > 0,
   );
