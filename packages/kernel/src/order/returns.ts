import type { Position } from '@wae/contract';
import { leftQuantity } from './parcels';

type CountedPosition = Pick<Position, 'quantity' | 'removedQuantity'>;

/**
 * What the order costs: items that weren't removed, and the delivery. Equals
 * the channel's total, plus the items staff restored.
 */
export const orderTotalOf = (
   positions: Array<CountedPosition & Pick<Position, 'unitPrice'>>,
) =>
   positions.reduce((sum, p) => sum + leftQuantity(p) * p.unitPrice, 0);
