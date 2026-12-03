type Primitive = string | number | boolean | bigint | symbol | null | undefined;

export type CompareEntityKeys<T> = (keyof Partial<T>)[];

export function createShallowCompareEntity<const TKey extends PropertyKey>(
   comparableKeys: TKey[],
) {
   return <TComparableEntity extends Partial<Record<TKey, unknown>>>(
      entity1: TComparableEntity,
      entity2: NoInfer<TComparableEntity>,
      transform?: (params: {
         key: TKey;
         value: TComparableEntity[TKey];
         object: TComparableEntity;
      }) => TComparableEntity[TKey],
   ) => {
      for (const key of comparableKeys) {
         const value1 = transform
            ? transform({ key, value: entity1[key], object: entity1 })
            : entity1[key];
         const value2 = transform
            ? transform({ key, value: entity2[key], object: entity2 })
            : entity2[key];

         if (!Object.is(value1, value2)) {
            return false;
         }
      }

      return true;
   };
}
