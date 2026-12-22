import { orderTotalOf, refundableQuantity } from '@wae/kernel';
import { distributeNumber } from '@wae/lib';
import type { OrderModel, PositionModel } from '../types';
import { isOnReceipt, productsOfPosition } from './position-products';

/**
 * Net value in grosze, or null while the position isn't linked. Its price is
 * split evenly between its products, as on the receipt.
 */
function netOf(position: PositionModel): number | null {
   const products = productsOfPosition(position);

   if (!products.length) {
      return null;
   }

   const gross = position.unitPrice * refundableQuantity(position);

   return distributeNumber(gross, products.length).reduce(
      (net, share, i) =>
         net + Math.round((share * 100) / (100 + products[i].product.tax)),
      0,
   );
}

/**
 * The positions as they were charged. A refund may have removed items since,
 * and those are added back. Null if that doesn't add up to the total: some of
 * a position's items had already been removed before recording.
 */
function chargedPositions({
   total,
   positions,
   refunds,
}: OrderModel['original']): Array<PositionModel> | null {
   if (orderTotalOf(positions) === total) {
      return positions;
   }

   const refundedIds = new Set(refunds.map((refund) => refund.positionId));
   const charged = positions.map((position) =>
      refundedIds.has(position.id)
         ? { ...position, removedQuantity: 0 }
         : position,
   );

   return orderTotalOf(charged) === total ? charged : null;
}

/**
 * In grosze. Net and VAT are null when they aren't known, e.g. while something
 * isn't linked to a product.
 */
export function getOrderTotals(order: OrderModel['original']) {
   const { total } = order;
   const nets = chargedPositions(order)?.filter(isOnReceipt).map(netOf) ?? [
      null,
   ];
   const net = nets.reduce<number | null>(
      (sum, value) => (sum === null || value === null ? null : sum + value),
      0,
   );

   return { gross: total, net, vat: net === null ? null : total - net };
}
