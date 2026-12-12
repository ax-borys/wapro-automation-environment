import type { AnyColumn } from 'drizzle-orm';
import { and, eq, or } from 'drizzle-orm';

export type SrcExternalId = { src: string; externalId: string };

export type keySrcExternalId = (
   keySrc: string,
   keyExternalId: string,
) => string;

export function mapBySrcExternalId<T extends SrcExternalId>(
   values: Array<T>,
): [Map<string, T>, keySrcExternalId] {
   const key = (
      keySrc: SrcExternalId['src'],
      keyExternalId: SrcExternalId['externalId'],
   ) =>
      // JSON keeps the two parts apart: glued as text, ('wapro', '1x') and
      // ('wapro1', 'x') would both be 'wapro1x'.
      JSON.stringify([keySrc, keyExternalId]);

   return [
      new Map(values.map((value) => [key(value.src, value.externalId), value])),
      key,
   ];
}

export function buildSrcExternalIdCondition<T extends SrcExternalId>(
   rows: Array<T>,
   columnMap: {
      src: AnyColumn;
      externalId: AnyColumn;
   },
) {
   if (!rows.length) {
      return undefined;
   }

   return or(
      ...rows.map((row) =>
         and(
            eq(columnMap.src, row.src),
            eq(columnMap.externalId, row.externalId),
         ),
      ),
   );
}

type SrcExternalIdCondition = { OR: Array<SrcExternalId> };

export function buildSrcExternalIdQueryCondition<T extends SrcExternalId>(
   rows: Array<T>,
) {
   const condition: SrcExternalIdCondition = { OR: [] };

   rows.forEach((row) => {
      condition.OR.push({ src: row.src, externalId: row.externalId });
   });

   return condition;
}
