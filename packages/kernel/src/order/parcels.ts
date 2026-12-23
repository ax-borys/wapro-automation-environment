import type { Fulfillment, Position } from '@wae/contract';

/** One position in one shipment, as in shipment_positions. */
type ShipmentItem = {
   positionId: string;
   channelQuantity: number | null;
   staffQuantity: number | null;
};

export type ShipmentFacts = {
   id: string;
   items: Array<ShipmentItem>;
   trackingNumbers: Array<{ markedAt: Date | null }>;
};

type CountedPosition = Pick<
   Position,
   'id' | 'kind' | 'quantity' | 'removedQuantity'
>;

/** What says which items are in which parcel. A FullOrder fits. */
export type ParcelFacts = {
   positions: Array<CountedPosition>;
   shipments: Array<ShipmentFacts>;
};

/** A shipment is valid while one of its numbers isn't marked. */
export const isValidShipment = (
   shipment: Pick<ShipmentFacts, 'trackingNumbers'>,
) => shipment.trackingNumbers.some((number) => number.markedAt === null);

/** Items that weren't removed: they're in the order, and sent. */
export const leftQuantity = (
   position: Pick<Position, 'quantity' | 'removedQuantity'>,
) => position.quantity - position.removedQuantity;

const knownQuantity = (item: ShipmentItem) =>
   item.staffQuantity ?? item.channelQuantity;

/** Whether the shipment holds any of the position, counted or not. */
export const isHeld = (item: ShipmentItem) => knownQuantity(item) !== 0;

/** Whether the shipment is valid and holds items. An empty one sends nothing. */
export const isSending = (
   shipment: Pick<ShipmentFacts, 'items' | 'trackingNumbers'>,
) =>
   isValidShipment(shipment) && shipment.items.some((item) => isHeld(item));

/** A return proves that the parcel was handed over. */
export const hasReturnedItems = (
   order: { positions: Array<Pick<Position, 'id' | 'returnedQuantity'>> },
   shipment: Pick<ShipmentFacts, 'items'>,
): boolean =>
   shipment.items.some(
      (item) =>
         isHeld(item) &&
         order.positions.some(
            (p) => p.id === item.positionId && p.returnedQuantity > 0,
         ),
   );

/**
 * Splits the items without a known count between the valid shipments that hold
 * them, the older ones first and at least one each. Returns the counts by
 * shipment id. So 3 mugs in two parcels are 2 and 1, and 3 in the other one
 * once a number is marked.
 */
function splitUnknown(facts: ParcelFacts, position: CountedPosition) {
   const holding = facts.shipments
      .filter(isValidShipment)
      .sort((a, b) => (a.id < b.id ? -1 : 1))
      .flatMap(({ id, items }) => {
         const item = items.find((i) => i.positionId === position.id);

         return item ? [{ id, known: knownQuantity(item) }] : [];
      });
   const unknown = holding.filter(({ known }) => known === null);
   const all = leftQuantity(position);
   const left =
      all -
      holding.reduce((sum, { known }) => sum + (known ?? 0), 0);

   return new Map(
      unknown.map(({ id }, index) => [
         id,
         all && Math.max(1, Math.ceil((left - index) / unknown.length)),
      ]),
   );
}

/**
 * What a shipment holds. quantity null = nobody knows how many, e.g. for a
 * shipment that isn't valid.
 */
export const itemsOf = <T extends CountedPosition>(
   facts: { positions: Array<T>; shipments: Array<ShipmentFacts> },
   shipment: ShipmentFacts,
): Array<{ position: T; quantity: number | null }> =>
   facts.positions.flatMap((position) => {
      const item = shipment.items.find((i) => i.positionId === position.id);

      if (!item) {
         return [];
      }

      const quantity =
         knownQuantity(item) ??
         splitUnknown(facts, position).get(shipment.id) ??
         null;

      return quantity === 0 ? [] : [{ position, quantity }];
   });

export type SendingFacts = ParcelFacts & {
   fulfillment: Pick<Fulfillment, 'deliveredAt'> | null;
};

/**
 * How many of the position's items the buyer got, or is getting. Two parcels
 * may hold the same item, e.g. when the first had a wrong address.
 */
export function sentQuantity(
   facts: SendingFacts,
   position: CountedPosition,
): number {
   const all = leftQuantity(position);

   if (facts.fulfillment?.deliveredAt) {
      return all;
   }

   const inParcels = facts.shipments
      .filter(isValidShipment)
      .flatMap((shipment) => itemsOf(facts, shipment))
      .filter((item) => item.position.id === position.id)
      .reduce((sum, { quantity }) => sum + (quantity ?? 0), 0);

   return Math.min(all, inParcels);
}

/** Whether the order still has items: ones that weren't removed. */
export const hasItemsLeft = (order: {
   positions: Array<Pick<Position, 'kind' | 'quantity' | 'removedQuantity'>>;
}): boolean =>
   order.positions.some(
      (p) => p.kind === 'PRODUCT' && leftQuantity(p) > 0,
   );

/** Whether every item that wasn't removed is on its way or delivered. */
export const isEverythingSent = (facts: SendingFacts): boolean =>
   facts.positions
      .filter(({ kind }) => kind === 'PRODUCT')
      .every((p) => sentQuantity(facts, p) === leftQuantity(p));

/** Why staff can't change what a shipment holds, or null. */
export function parcelProblem(order: {
   status: string;
   fulfillment: Pick<Fulfillment, 'status'> | null;
}): string | null {
   if (order.status === 'CANCELLED') {
      return 'its order is cancelled. Restore it first';
   }

   const status = order.fulfillment?.status;

   return status === 'DELIVERED' || status === 'RETURNED'
      ? `its order is ${status}`
      : null;
}
