/** Splits `items` into consecutive arrays of at most `size` items, keeping their order. */
export function chunk<T>(
   items: ReadonlyArray<T>,
   size: number,
): Array<Array<T>> {
   if (!Number.isInteger(size) || size < 1) {
      throw new RangeError(
         `Chunk size must be a positive integer, got ${size}.`,
      );
   }

   const chunks: Array<Array<T>> = [];

   for (let start = 0; start < items.length; start += size) {
      chunks.push(items.slice(start, start + size));
   }

   return chunks;
}
