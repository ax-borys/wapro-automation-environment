import type { Channel, ImportFailure } from '@wae/contract';
import type { Tx } from '@wae/db';
import { channelsTable, importFailuresTable, ordersTable } from '@wae/db';
import { and, desc, eq, isNull } from 'drizzle-orm';

export type OpenImportFailure = ImportFailure & {
   channel: Pick<Channel, 'type' | 'name' | 'retryWindow'>;
   /** null = the order isn't in WAE; otherwise WAE's copy is outdated. */
   orderId: string | null;
   /** Whether that copy is recorded: then only shipping is followed. */
   isRecorded: boolean;
};

/** Failures staff haven't dismissed, the newest first. */
export async function getImportFailures(
   tx: Tx,
): Promise<Array<OpenImportFailure>> {
   const rows = await tx
      .select({
         failure: importFailuresTable,
         channel: {
            type: channelsTable.type,
            name: channelsTable.name,
            retryWindow: channelsTable.retryWindow,
         },
         orderId: ordersTable.id,
         recordedAt: ordersTable.recordedAt,
      })
      .from(importFailuresTable)
      .innerJoin(
         channelsTable,
         eq(channelsTable.id, importFailuresTable.channelId),
      )
      .leftJoin(
         ordersTable,
         and(
            eq(ordersTable.channelId, importFailuresTable.channelId),
            eq(ordersTable.externalId, importFailuresTable.externalId),
         ),
      )
      .where(isNull(importFailuresTable.dismissedAt))
      .orderBy(desc(importFailuresTable.createdAt));

   return rows.map(({ failure, channel, orderId, recordedAt }) => ({
      ...failure,
      channel,
      orderId,
      isRecorded: recordedAt !== null,
   }));
}
