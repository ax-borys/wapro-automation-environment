type Primitive = string | number | null | undefined;

export function createShallowCompareEntity<const TKey extends string>(
   comparableKeys: readonly TKey[],
) {
   return (
      entity1: Record<TKey, Primitive>,
      entity2: Record<TKey, Primitive>,
   ) => {
      for (const key of comparableKeys) {
         if (!Object.is(entity1[key], entity2[key])) {
            return false;
         }
      }

      return true;
   };
}
