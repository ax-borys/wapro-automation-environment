import { describe, expect, it } from 'vitest';
import { getUserNames } from './users';
import { store } from '../store/store';
import { makeUser } from '../test/helpers';

describe('getUserNames', () => {
   it('returns an empty list when there are no users', () => {
      expect(getUserNames()).toEqual([]);
   });

   it('returns every stored user', () => {
      store.getState().setUser(makeUser('alice'));
      store.getState().setUser(makeUser('bob'));

      expect(getUserNames().sort()).toEqual(['alice', 'bob']);
   });
});
