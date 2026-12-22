/** One value per key: the last one wins, in the place of the first. */
export function uniqueBy<T, K>(
   values: ReadonlyArray<T>,
   keyOf: (value: T) => K,
): Array<T> {
   return [...new Map(values.map((v) => [keyOf(v), v])).values()];
}
