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
