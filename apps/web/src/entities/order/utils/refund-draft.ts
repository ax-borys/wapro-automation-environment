import type { FullOrder } from '@wae/contract';
import type { RefundFacts } from '@wae/kernel';
import {
   compensationLeft,
   refundLeftFor,
   refundNeededQuantity,
   refundProblem,
   refundableQuantity,
   refundedItemsLeft,
} from '@wae/kernel';
import { newId, parseAmount, toAmountInput } from '@wae/lib';

/** One row of the refund form. */
export type RefundLine = {
   /** The new refund's id. Sending the form again doesn't refund twice. */
   id: string;
   kind: 'PRODUCT' | 'DELIVERY' | 'COMPENSATION';
   /** null = compensation. */
   positionId: string | null;
   title: string;
   unitPrice: number;
   maxQuantity: number;
   /** What can still be refunded, in grosze. */
   left: number;
   /** The part of it for items that are refunded already, in parts. */
   leftForRefunded: number;
   /**
    * How many more are refunded. A delivery or compensation is 0 or 1. An item's
    * 0 with an amount = another part of the refunded ones' price.
    */
   quantity: number;
   /** As typed, e.g. "12,50". */
   amount: string;
};

type Position = FullOrder['positions'][number];

/** Whether staff chose to refund something of the line. */
const isChosen = (line: RefundLine) =>
   line.quantity > 0 || (line.leftForRefunded > 0 && line.amount.trim() !== '');

/** The channel has nothing left of the order, and staff restored nothing. */
const isEverythingRemoved = (positions: Array<Position>) =>
   positions
      .filter((p) => p.kind === 'PRODUCT')
      .every((p) => p.sourceQuantity === 0 && p.restoredQuantity === 0);

/** The line with its amount for a new quantity: the price, or what is left. */
export const withQuantity = (
   line: RefundLine,
   quantity: number,
): RefundLine => ({
   ...line,
   quantity,
   amount:
      quantity === 0
         ? ''
         : toAmountInput(Math.min(quantity * line.unitPrice, line.left)),
});

/** How many of a position the form starts with. */
function suggestedQuantity(position: Position, order: FullOrder): number {
   if (position.kind === 'PRODUCT') {
      return refundNeededQuantity(order, position);
   }

   // With no items left the buyer usually gets the delivery back as well.
   return isEverythingRemoved(order.positions) &&
      order.positions.some((p) => refundNeededQuantity(order, p) > 0)
      ? 1
      : 0;
}

/** Everything that can still be refunded, with what the channel removed chosen. */
export function refundLinesOf(order: FullOrder): Array<RefundLine> {
   const lines = order.positions
      .map((position) =>
         withQuantity(
            {
               id: newId(),
               kind: position.kind,
               positionId: position.id,
               title: position.title,
               unitPrice: position.unitPrice,
               maxQuantity:
                  position.kind === 'PRODUCT'
                     ? refundableQuantity(order, position)
                     : 1,
               left: refundLeftFor(order, position),
               leftForRefunded: refundedItemsLeft(order, position),
               quantity: 0,
               amount: '',
            },
            suggestedQuantity(position, order),
         ),
      )
      .filter(
         (line) =>
            line.left > 0 &&
            (line.maxQuantity > 0 || line.leftForRefunded > 0),
      );
   const left = compensationLeft(order);

   return left > 0
      ? [
           ...lines,
           {
              id: newId(),
              kind: 'COMPENSATION',
              positionId: null,
              title: 'Compensation',
              unitPrice: 0,
              maxQuantity: 1,
              left,
              leftForRefunded: 0,
              quantity: 0,
              amount: '',
           },
        ]
      : lines;
}

/** The refunds to send, or what is wrong with the form. */
export function refundsOf(order: FullOrder, lines: Array<RefundLine>) {
   const refunds: Array<{
      id: string;
      positionId: string | null;
      amount: number;
      quantity?: number;
   }> = [];
   // The caps count the refunds of this form too.
   const allRefunds: RefundFacts['refunds'] = [...order.refunds];

   for (const line of lines.filter((l) => isChosen(l))) {
      const amount = parseAmount(line.amount);

      if (!amount) {
         return { problem: `Enter an amount for “${line.title}”.` };
      }

      if (
         line.kind === 'PRODUCT' &&
         amount > line.quantity * line.unitPrice + line.leftForRefunded
      ) {
         return {
            problem: `“${line.title}”: the amount is higher than the price.`,
         };
      }

      const refund = { positionId: line.positionId, amount };
      const problem = refundProblem({ ...order, refunds: allRefunds }, refund);

      if (problem) {
         return { problem: `“${line.title}”: ${problem}.` };
      }

      const isItem = line.kind === 'PRODUCT';

      refunds.push({
         id: line.id,
         ...refund,
         ...(isItem && { quantity: line.quantity }),
      });
      allRefunds.push({ ...refund, quantity: isItem ? line.quantity : null });
   }

   return refunds.length
      ? { refunds, total: refunds.reduce((sum, r) => sum + r.amount, 0) }
      : { problem: 'Choose what to refund.' };
}
