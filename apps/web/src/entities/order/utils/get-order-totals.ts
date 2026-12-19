import currency from 'currency.js';
import { getOfferNet } from '../../offer';
import type { OfferModel } from '../../offer';
import type { OrderModel } from '../types';
import { resolvePositionOffer } from './get-order-stage';

/**
 * Gross is what the buyer paid. Net and VAT use each position's own VAT rate,
 * and are null while any offer is unlinked (its rate isn't known yet).
 */
export function getOrderTotals(
   order: OrderModel,
   offers: Record<OfferModel['id'], OfferModel>,
) {
   const gross = currency(order.original.totalToPay, { fromCents: true });

   let net: currency | null = currency(0);

   for (const position of order.positions) {
      const offer = resolvePositionOffer(position, offers);
      const lineNet = getOfferNet(offer, position.price * position.quantity);

      if (!lineNet) {
         net = null;
         break;
      }

      net = net.add(lineNet);
   }

   return { gross, net, vat: net ? gross.subtract(net) : null };
}
