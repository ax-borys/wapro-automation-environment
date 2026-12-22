import type { DeliveryMethod, Order, Position, Product } from '@wae/contract';
import { businessRuleViolation } from '@wae/error';
import { refundableQuantity } from '@wae/kernel';
import { distributeNumber, formatGrosze } from '@wae/lib';
import type { ReceiptPosition } from '@wae/wapro';

type SoldProduct = {
   product: Pick<Product, 'externalId' | 'tax' | 'name'>;
   /** How many of it are in one piece of the position. */
   quantity: number;
};

/** What a receipt follows from. */
export type ReceiptOrder = Pick<Order, 'externalId' | 'total'> & {
   positions: Array<
      Pick<
         Position,
         'kind' | 'title' | 'quantity' | 'removedQuantity' | 'unitPrice'
      > & {
         offer: { items: Array<SoldProduct> } | null;
         deliveryMethod:
            | (Pick<DeliveryMethod, 'name'> & {
                 product: SoldProduct['product'] | null;
              })
            | null;
      }
   >;
};

const VAT_CODES = { 0: '0', 8: '8', 23: '23' } as const;

const toPln = (grosze: number) => grosze / 100;

/** The products of one piece, each with its part of the piece's price. */
function productsOf(
   { offer, deliveryMethod }: ReceiptOrder['positions'][number],
): Array<SoldProduct> {
   if (offer) {
      return offer.items;
   }

   return deliveryMethod?.product
      ? [{ product: deliveryMethod.product, quantity: 1 }]
      : [];
}

/** How many times each price occurs. */
function countPrices(prices: Array<number>): Map<number, number> {
   const counts = new Map<number, number>();

   for (const price of prices) {
      counts.set(price, (counts.get(price) ?? 0) + 1);
   }

   return counts;
}

/**
 * What goes on the receipt: items that weren't removed, and a paid delivery.
 * A piece's price is split equally between the offer's products, and then
 * between the pieces of each product; a grosz that can't be split makes one of
 * them dearer.
 */
export function receiptPositions(order: ReceiptOrder): Array<ReceiptPosition> {
   const positions: Array<ReceiptPosition> = [];
   let total = 0;

   for (const position of order.positions) {
      const pieces = refundableQuantity(position);

      if (pieces === 0) {
         continue;
      }

      // WAPRO doesn't need a delivery that costs nothing.
      if (position.kind === 'DELIVERY' && position.unitPrice === 0) {
         continue;
      }

      const products = productsOf(position);

      if (!products.length) {
         throw businessRuleViolation(
            `Order ${order.externalId}: "${position.title}" isn't linked to a ` +
               'WAPRO product.',
         );
      }

      const shares = distributeNumber(position.unitPrice, products.length);

      products.forEach(({ product, quantity }, i) => {
         const prices = countPrices(distributeNumber(shares[i], quantity));

         for (const [price, times] of prices) {
            total += price * times * pieces;
            positions.push({
               productId: Number(product.externalId),
               priceBrutto: toPln(price),
               priceNetto: toPln(
                  Math.round((price * 100) / (100 + product.tax)),
               ),
               quantity: times * pieces,
               discount: 0,
               vatCode: VAT_CODES[product.tax],
            });
         }
      });
   }

   if (!positions.length) {
      throw businessRuleViolation(
         `Order ${order.externalId} has nothing left to put on a receipt.`,
      );
   }

   if (total !== order.total) {
      throw businessRuleViolation(
         `Order ${order.externalId} costs ${formatGrosze(order.total)}, but its ` +
            `receipt would be for ${formatGrosze(total)}.`,
      );
   }

   return positions;
}
