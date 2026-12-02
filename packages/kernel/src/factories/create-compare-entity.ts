type Primitive = string | number | boolean | bigint | symbol | null | undefined;

export type CompareEntityKeys<T> = (keyof Partial<T>)[];

export function createShallowCompareEntity<const TKey extends PropertyKey>(
   comparableKeys: TKey[],
) {
   return (
      entity1: Partial<Record<TKey, Primitive>>,
      entity2: Partial<Record<TKey, Primitive>>,
   ) => {
      for (const key of comparableKeys) {
         if (!Object.is(entity1[key], entity2[key])) {
            return false;
         }
      }

      return true;
   };
}
