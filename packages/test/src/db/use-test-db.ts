import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterAll, beforeAll, beforeEach } from 'vitest';
import { migrate } from 'drizzle-orm/libsql/migrator';
import { reset } from 'drizzle-seed';
import {
   addressesTable,
   customersTable,
   deliveriesTable,
   filePath,
   initDb,
   invoicesTable,
   itemsTable,
   migrationsFolder,
   offersTable,
   ordersTable,
   positionsTable,
   productsTable,
   receiptsTable,
   recipientsTable,
} from '@wae/db';

const tables = [
   addressesTable,
   customersTable,
   recipientsTable,
   deliveriesTable,
   ordersTable,
   receiptsTable,
   invoicesTable,
   positionsTable,
   productsTable,
   offersTable,
   itemsTable,
];

const DB_FILENAME = 'vitest.test.db';

/**
 * Gives the test file its own SQLite database: a migrated temp file, emptied before
 * each test and removed after the file. Call it once in a Vitest setup file.
 */
export function useTestDb() {
   let dir: string | null = null;
   let db: ReturnType<typeof initDb> | null = null;
   let testFilePath: string | null = null;

   const assertTestDb = () => {
      if (filePath !== testFilePath) {
         throw new Error(
            'Refuse to perform actions on non-testing database. Database has been initialized before.',
         );
      }
   };

   beforeAll(async () => {
      dir = mkdtempSync(join(tmpdir(), 'vitest-test-db-'));
      testFilePath = join(dir, DB_FILENAME);

      db = initDb(testFilePath);
      assertTestDb();

      await migrate(db, { migrationsFolder });
   });

   beforeEach(async () => {
      if (!db) {
         throw new Error('Database is not initialized.');
      }
      assertTestDb();

      await reset(db, tables);
   });

   afterAll(() => {
      db?.$client.close();

      if (dir) {
         try {
            rmSync(dir, {
               force: true,
               recursive: true,
               maxRetries: 10,
               retryDelay: 200,
            });
         } catch (error) {
            console.warn(`Could not remove ${dir}:`, error);
         }
      }
   });
}
