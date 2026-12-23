import type { Position } from '@wae/contract';
import type { ParcelFacts, SendingFacts } from './parcels';
import {
   isHeld,
   isValidShipment,
   leftQuantity,
   sentQuantity,
} from './parcels';
import type { RefundedFacts } from './refunds';
import { refundNeededQuantity, refundedQuantity } from './refunds';

/**
 * Which items leave the order. Two things ask for it: the channel cancels items
 * and staff refund them. A valid parcel, or a delivery by hand, holds items:
 * they can't leave. A recorded order holds them too, until they're refunded.
 * Staff can always restore what left, except items that aren't on the document.
 */

type RemovalFacts = SendingFacts & RefundedFacts;

type RemovalPosition = ParcelFacts['positions'][number] &
   Parameters<typeof refundNeededQuantity>[1] &
   Pick<Position, 'returnedQuantity'>;

/** Items removed before recording: they aren't on the document. */
const notChargedQuantity = ({
   quantity,
   chargedQuantity,
}: Pick<Position, 'quantity' | 'chargedQuantity'>) =>
   chargedQuantity === null ? 0 : quantity - chargedQuantity;

/** Refunded items that didn't come back. */
const refundedAwayQuantity = (
   facts: RefundedFacts,
   position: RemovalPosition,
) =>
   Math.max(
      0,
      refundedQuantity(facts, position) - position.returnedQuantity,
   );

/** Items on the document that the channel cancelled, or that were refunded. */
const unwantedQuantity = (facts: RefundedFacts, position: RemovalPosition) =>
   Math.max(
      position.sourceQuantity === null
         ? 0
         : position.quantity -
              position.sourceQuantity -
              notChargedQuantity(position),
      refundedAwayQuantity(facts, position),
   );

/** How many items a valid parcel, the buyer or a return holds. */
function heldQuantity(
   facts: RemovalFacts,
   position: RemovalPosition,
): number {
   const isInParcel = facts.shipments.some(
      (shipment) =>
         isValidShipment(shipment) &&
         shipment.items.some(
            (item) => item.positionId === position.id && isHeld(item),
         ),
   );
   // A parcel holds at least one of what it lists, so they can't all be gone,
   // e.g. after staff marked it by mistake.
   const current =
      isInParcel && leftQuantity(position) === 0
         ? { ...position, removedQuantity: notChargedQuantity(position) }
         : position;

   return Math.max(
      position.returnedQuantity,
      sentQuantity(
         {
            ...facts,
            positions: facts.positions.map((p) =>
               p.id === position.id ? current : p,
            ),
         },
         current,
      ),
   );
}

/** How many of the position's items left the order, and how many staff keep. */
export function removalOf(
   facts: RemovalFacts,
   position: RemovalPosition,
): Pick<Position, 'removedQuantity' | 'restoredQuantity'> {
   if (position.kind !== 'PRODUCT') {
      return { removedQuantity: 0, restoredQuantity: 0 };
   }

   const notCharged = notChargedQuantity(position);
   const unwanted = unwantedQuantity(facts, position);
   // The channel has them again, or they came back: nothing to keep any more.
   const restoredQuantity = Math.min(position.restoredQuantity, unwanted);
   const leaving = Math.min(
      unwanted - restoredQuantity,
      // The document holds what the channel cancelled, until it's refunded.
      position.chargedQuantity === null
         ? unwanted
         : refundedAwayQuantity(facts, position),
      position.quantity - notCharged - heldQuantity(facts, position),
   );

   return {
      removedQuantity: notCharged + Math.max(0, leaving),
      restoredQuantity,
   };
}

/**
 * How many items staff may keep, in total: ones that left the order, and ones
 * the channel cancelled that something still holds.
 */
export const restorableQuantity = (
   order: RefundedFacts,
   position: RemovalPosition,
): number =>
   order.status === 'CANCELLED' || position.kind !== 'PRODUCT'
      ? 0
      : position.restoredQuantity +
        position.removedQuantity -
        notChargedQuantity(position) +
        refundNeededQuantity(order, position);

/**
 * What a refund of more items does to them. Ones that already came back go
 * first, then ones that weren't sent, which leave the order, then sent ones:
 * those are recorded as returned (staff can lower that).
 */
export function refundedItemsOf(
   facts: RemovalFacts,
   position: RemovalPosition,
   quantity: number,
): Pick<
   Position,
   'removedQuantity' | 'restoredQuantity' | 'returnedQuantity'
> {
   const refunded = refundedQuantity(facts, position);
   const gone =
      position.returnedQuantity +
      position.removedQuantity -
      notChargedQuantity(position);
   const alreadyGone = Math.min(quantity, Math.max(0, gone - refunded));
   const left = leftQuantity(position);
   const removed = Math.min(
      quantity - alreadyGone,
      left - sentQuantity(facts, position),
   );
   const returnedQuantity = Math.min(
      left - removed,
      position.returnedQuantity + quantity - alreadyGone - removed,
   );
   // An item staff kept earlier is refunded now, so it leaves after all.
   const newlyUnwanted =
      Math.max(
         unwantedQuantity(facts, position),
         refunded + quantity - returnedQuantity,
      ) - unwantedQuantity(facts, position);

   return {
      removedQuantity: position.removedQuantity + removed,
      restoredQuantity: Math.max(
         0,
         Math.min(
            position.restoredQuantity,
            position.restoredQuantity - removed + newlyUnwanted,
         ),
      ),
      returnedQuantity,
   };
}
