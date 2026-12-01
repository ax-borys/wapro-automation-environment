type Primitive = string | number | null | undefined;

export function createShallowCompareEntity<
   TEntity extends Record<string, Primitive>,
   TKey extends keyof TEntity = keyof TEntity,
>(comparableKeys: TKey[]): (entity1: TEntity, entity2: TEntity) => boolean {
   return (entity1: TEntity, entity2: TEntity) => {
      for (const key of comparableKeys) {
         if (!Object.is(entity1[key], entity2[key])) {
            return false;
         }
      }

      return true;
   };
}
