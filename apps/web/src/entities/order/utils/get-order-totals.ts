import { distributeNumber } from '@wae/lib';
import type { OrderModel, PositionModel } from '../types';
import {
   chargedQuantityOf,
   isOnReceipt,
   productsOfPosition,
} from './position-products';

/**
 * Net value in grosze, or null while the position isn't linked. Its price is
 * split evenly between its products, as on the receipt.
 */
function netOf(position: PositionModel): number | null {
   const products = productsOfPosition(position);

   if (!products.length) {
      return null;
   }

   const gross = position.unitPrice * chargedQuantityOf(position);

   return distributeNumber(gross, products.length).reduce(
      (net, share, i) =>
         net + Math.round((share * 100) / (100 + products[i].product.tax)),
      0,
   );
}

/**
 * In grosze. Net and VAT are null when they aren't known, e.g. while something
 * isn't linked to a product.
 */
export function getOrderTotals(order: OrderModel['original']) {
   const { total, positions } = order;
   const nets = positions.filter(isOnReceipt).map(netOf);
   const net = nets.reduce<number | null>(
      (sum, value) => (sum === null || value === null ? null : sum + value),
      0,
   );

   return { gross: total, net, vat: net === null ? null : total - net };
}
