import { newId } from '@wae/lib';
import {
   positionsTable,
   shipmentPositionsTable,
   shipmentsTable,
   trackingNumbersTable,
} from '@wae/db';
import type { ChannelOrder, Order } from '@wae/contract';
import type { Tx } from '@wae/db';
import { eq } from 'drizzle-orm';

/**
 * Saves the channel's parcels and tracking numbers. Nothing is deleted:
 * - a number that disappears is marked by the channel; one that comes back is
 *   unmarked, but only if the channel marked it;
 * - one whose items came back isn't marked: they were handed over. If staff
 *   undo the return, the next pull marks it;
 * - a staff mark stays;
 * - a new number on a cancelled order is saved marked, so it stays cancelled.
 * Which positions a shipment holds is set once: staff may change it later.
 * Items without the channel's id (orders from the old database) count as part
 * of every shipment: nobody can tell which one holds them.
 */
export async function saveShipments(
   tx: Tx,
   order: Pick<Order, 'id' | 'status'>,
   incoming: ChannelOrder['shipments'],
): Promise<void> {
   const positions = await tx
      .select({
         id: positionsTable.id,
         kind: positionsTable.kind,
         externalId: positionsTable.externalId,
      })
      .from(positionsTable)
      .where(eq(positionsTable.orderId, order.id));
   const stored = await tx.query.shipmentsTable.findMany({
      where: { orderId: order.id },
      with: { trackingNumbers: true, positions: { with: { returns: true } } },
   });
   const isCancelled = order.status === 'CANCELLED';
   const channelMark = { markedAt: new Date(), markedBy: 'CHANNEL' } as const;
   const stillThere = new Set<string>();

   for (const shipment of incoming) {
      const existing = stored.find((s) => s.externalId === shipment.externalId);
      const shipmentId = existing?.id ?? newId();

      if (!existing) {
         await tx.insert(shipmentsTable).values({
            id: shipmentId,
            orderId: order.id,
            externalId: shipment.externalId,
         });

         // A position removed before it was saved has no row.
         const held = positions.filter(
            ({ kind, externalId }) =>
               kind === 'PRODUCT' &&
               (externalId === null ||
                  shipment.positionExternalIds.includes(externalId)),
         );

         for (const { id: positionId } of held) {
            await tx
               .insert(shipmentPositionsTable)
               .values({ id: newId(), shipmentId, positionId });
         }
      }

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

         if (known.onChannel) {
            continue;
         }

         // Back on the channel: undo the channel's own mark.
         const unmark = known.markedBy === 'CHANNEL' && !isCancelled;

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
      .filter((s) => s.positions.every((p) => p.returns.length === 0))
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
