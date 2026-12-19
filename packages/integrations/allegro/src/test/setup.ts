import { beforeEach } from 'vitest';
import {
   createPersistentStore,
   providePersistentStore,
   store,
} from '../store/store';
import { memoryStorage } from '@wae/test';
import { TEST_CONFIG } from '../testing';

// The package keeps a single store instance per module graph, and Vitest isolates
// every test file, so the store is provided once per file and emptied before each test.
const storage = memoryStorage();

providePersistentStore(
   createPersistentStore({
      name: 'allegro-test',
      storage,
      config: TEST_CONFIG,
   }),
);

beforeEach(() => {
   storage.clear();
   store.setState({ _users: {} });
});
