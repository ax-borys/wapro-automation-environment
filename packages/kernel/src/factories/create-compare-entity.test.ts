import { createShallowCompareEntity } from './create-compare-entity';

const getEntity = () => ({
   id: 'uuid-123-123-123',
   name: 'Jhon',
   age: 28,
   createdAt: '2005-11-25T00:00:00.000Z',
});

describe('createShallowCompareEntity()', () => {
   it('should return true for matching objects', () => {
      const entity1 = getEntity();
      const entity2 = getEntity();

      const compareEntity = createShallowCompareEntity<typeof entity1>([
         'age',
         'createdAt',
         'id',
         'name',
      ]);

      const result = compareEntity(entity1, entity2);

      expect(result).toBe(true);
   });

   it('should return false when one field does not match', () => {
      const entity1 = getEntity();
      const entity2 = getEntity();

      entity2.id = 'another-id';

      const compareEntity = createShallowCompareEntity<typeof entity1>([
         'age',
         'createdAt',
         'id',
         'name',
      ]);

      const result = compareEntity(entity1, entity2);

      expect(result).toBe(false);
   });

   it('should return true when only few matching fields are specified', () => {
      const entity1 = getEntity();
      const entity2 = getEntity();

      const compareEntity = createShallowCompareEntity<typeof entity1>([
         'age',
         'createdAt',
      ]);

      const result = compareEntity(entity1, entity2);

      expect(result).toBe(true);
   });

   it('should return false when only few fields are specified and does not match', () => {
      const entity1 = getEntity();
      const entity2 = getEntity();

      entity2.age += 1;

      const compareEntity = createShallowCompareEntity<typeof entity1>([
         'age',
         'createdAt',
      ]);

      const result = compareEntity(entity1, entity2);

      expect(result).toBe(false);
   });
});
