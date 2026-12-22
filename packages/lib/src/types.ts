type UnionToIntersection<U> = (
   U extends unknown ? (k: U) => void : never
) extends (k: infer I) => void
   ? I
   : never;

type LastOf<U> =
   UnionToIntersection<
      U extends unknown ? () => U : never
   > extends () => infer R
      ? R
      : never;

type UnionToTuple<U, L = LastOf<U>> = [U] extends [never]
   ? []
   : [...UnionToTuple<Exclude<U, L>>, L];

type Prefixes<T extends ReadonlyArray<unknown>> = T extends readonly [
   ...infer Init,
   unknown,
]
   ? Prefixes<Init> | T
   : never;

export type PrefixUnion<U> = Prefixes<UnionToTuple<U>>;

/** A drizzle relational-query filter for a date column: from `gte`, until `lte`. */
export type DateRangeFilter = { gte?: Date; lte?: Date };
