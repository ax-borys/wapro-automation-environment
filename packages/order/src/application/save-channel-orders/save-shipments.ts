import { newId } from '@wae/lib';
import {
   shipmentPositionsTable,
   shipmentsTable,
   trackingNumbersTable,
} from '@wae/db';
import type { ChannelOrder, RecordedChannelOrder } from '@wae/contract';
import type { Tx } from '@wae/db';
import { hasReturnedItems, parcelProblem } from '@wae/kernel';
import { eq } from 'drizzle-orm';
import type { OrderFacts } from '../../services/order-facts';
import { loadOrderFacts } from '../../services/order-facts';
import { isShownCancelled } from './channel-cancellation';

type IncomingShipment = ChannelOrder['shipments'][number];

/** How many of the position's items the shipment has. null = it doesn't say. */
function reportedQuantity(
   { externalId }: OrderFacts['positions'][number],
   shipment: IncomingShipment,
): number | null {
   // Orders from the old database: nobody can tell which parcel holds them.
   if (externalId === null) {
      return null;
   }

   const held = shipment.positions.find((p) => p.externalId === externalId);

   return held ? held.quantity : 0;
}

/**
 * Follows what the channel says a shipment holds, and never touches what staff
 * changed. Three things stay as they were: everything once the order is
 * delivered or came back, returned items, and items that left the order. The
 * last ones don't leave a parcel that is on its way.
 */
async function saveItems(
   tx: Tx,
   order: OrderFacts,
   shipment: IncomingShipment,
   stored: OrderFacts['shipments'][number] | undefined,
   shipmentId: string,
   leftOnChannel: ReadonlySet<string>,
): Promise<void> {
   if (stored && parcelProblem(order)) {
      return;
   }

   for (const position of order.positions) {
      const channelQuantity = reportedQuantity(position, shipment);
      const item = stored?.items.find((i) => i.positionId === position.id);

      if (position.kind !== 'PRODUCT') {
         continue;
      }

      if (!item) {
         if (channelQuantity !== 0) {
            await tx.insert(shipmentPositionsTable).values({
               id: newId(),
               shipmentId,
               positionId: position.id,
               channelQuantity,
            });
         }
         continue;
      }

      const hasLeftOrder =
         position.externalId !== null &&
         !leftOnChannel.has(position.externalId);

      if (
         item.channelQuantity === channelQuantity ||
         position.returnedQuantity > 0 ||
         hasLeftOrder
      ) {
         continue;
      }

      await tx
         .update(shipmentPositionsTable)
         .set({
            channelQuantity,
            // The channel says the same now, so it's no longer staff's change.
            ...(item.staffQuantity === channelQuantity && {
               staffQuantity: null,
            }),
         })
         .where(eq(shipmentPositionsTable.id, item.id));
   }
}

/** The stored shipment: also one staff added, once the channel has its number. */
const findStored = (
   stored: OrderFacts['shipments'],
   { externalId, trackingNumbers }: IncomingShipment,
) =>
   stored.find((s) => s.externalId === externalId) ??
   stored.find(
      (s) =>
         s.externalId === null &&
         s.trackingNumbers.some((own) =>
            trackingNumbers.some(({ number }) => number === own.number),
         ),
   );

/**
 * Saves the channel's parcels and tracking numbers. Nothing is deleted:
 * - a number that disappears is marked by the channel; one that comes back is
 *   unmarked, but only if the channel marked it;
 * - one whose items came back isn't marked: they were handed over. If staff
 *   undo the return, the next pull marks it;
 * - a staff mark stays;
 * - a new number on a cancelled order is saved marked, so it stays cancelled.
 *   Once the cancellation is over, the channel's marks on numbers it still has
 *   are taken off: they were only there because of it.
 */
export async function saveShipments(
   tx: Tx,
   orderId: string,
   incoming: Pick<
      RecordedChannelOrder,
      'positions' | 'shipments' | 'cancelledAt' | 'fulfillmentStatus'
   >,
): Promise<void> {
   const order = await loadOrderFacts(tx, orderId);
   const stored = order.shipments;
   const isCancelled = order.status === 'CANCELLED';
   const isCancellationOver = !isCancelled && !isShownCancelled(incoming);
   const channelMark = { markedAt: new Date(), markedBy: 'CHANNEL' } as const;
   const stillThere = new Set<string>();
   const leftOnChannel = new Set(
      incoming.positions
         .filter(({ quantity }) => quantity > 0)
         .map(({ externalId }) => externalId),
   );

   for (const shipment of incoming.shipments) {
      const existing = findStored(stored, shipment);
      const shipmentId = existing?.id ?? newId();

      if (!existing) {
         await tx.insert(shipmentsTable).values({
            id: shipmentId,
            orderId,
            externalId: shipment.externalId,
         });
      } else if (existing.externalId === null) {
         await tx
            .update(shipmentsTable)
            .set({ externalId: shipment.externalId })
            .where(eq(shipmentsTable.id, shipmentId));
      }

      await saveItems(
         tx,
         order,
         shipment,
         existing,
         shipmentId,
         leftOnChannel,
      );

      for (const { number, carrier } of shipment.trackingNumbers) {
         const known = existing?.trackingNumbers.find(
            (n) => n.number === number,
         );

         if (!known) {
            // The channel may repeat a number within one shipment.
            await tx
               .insert(trackingNumbersTable)
               .values({
                  id: newId(),
                  shipmentId,
                  number,
                  carrier,
                  source: 'CHANNEL',
                  onChannel: true,
                  ...(isCancelled && channelMark),
               })
               .onConflictDoNothing();
            continue;
         }

         stillThere.add(known.id);

         const isBack = !known.onChannel;
         const unmark =
            known.markedBy === 'CHANNEL' &&
            (isCancellationOver || (isBack && !isCancelled));

         if (!isBack && !unmark) {
            continue;
         }

         await tx
            .update(trackingNumbersTable)
            .set({
               onChannel: true,
               ...(unmark && { markedAt: null, markedBy: null }),
            })
            .where(eq(trackingNumbersTable.id, known.id));
      }
   }

   const gone = stored
      .filter((shipment) => !hasReturnedItems(order, shipment))
      .flatMap((s) => s.trackingNumbers)
      .filter(
         (n) => n.source === 'CHANNEL' && n.onChannel && !stillThere.has(n.id),
      );

   for (const number of gone) {
      await tx
         .update(trackingNumbersTable)
         .set({
            onChannel: false,
            ...(number.markedAt === null && channelMark),
         })
         .where(eq(trackingNumbersTable.id, number.id));
   }
}
