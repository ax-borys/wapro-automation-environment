import { afterEach, beforeEach } from 'vitest';
import { providePersistentStore } from '@wae/allegro';
import { useTestDb } from '@wae/test';
import { backgroundDone } from '../helpers/in-background';
import { allegroStore, allegroStorage } from './allegro';

// Each test file runs in its own module graph, so the Allegro store is provided once
// per file and emptied before each test. The database is a fresh SQLite file per file.
providePersistentStore(allegroStore);

useTestDb();

beforeEach(() => {
   allegroStorage.clear();
   allegroStore.setState({ _users: {} });
});

// Pushes and syncs go on after the answer: one must not reach into the next test.
afterEach(backgroundDone);
