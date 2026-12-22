type DateInput = string | number;

type DateKeys<T> = {
   [K in keyof T]-?: [NonNullable<T[K]>] extends [never]
      ? never
      : NonNullable<T[K]> extends DateInput
        ? K
        : never;
}[keyof T];

type ToDate<V> = V extends DateInput ? Date : V;

type NormalizedDates<T, TKey extends keyof T> = {
   [K in keyof T]: K extends TKey ? ToDate<T[K]> : T[K];
};

export function normalizeDateFields<T extends object, TKey extends DateKeys<T>>(
   obj: T,
   keys: Array<TKey>,
): NormalizedDates<T, TKey> {
   const dates = Object.fromEntries(
      keys.flatMap((key) => {
         const value = obj[key];

         return typeof value === 'string' || typeof value === 'number'
            ? [[key, new Date(value)]]
            : [];
      }),
   );

   // TS can't follow the generic mapped type; the keys above are exactly TKey.
   // oxlint-disable-next-line typescript/no-unsafe-type-assertion
   return { ...obj, ...dates } as NormalizedDates<T, TKey>;
}
