import { resolve } from 'node:path';
import { drizzle } from 'drizzle-orm/libsql';
import { migrate } from 'drizzle-orm/libsql/migrator';
import { relations } from './schemas';

/**
 * Runs transactions one at a time: SQLite has one writer, and one that waits
 * for WAPRO would make the others fail with "database is locked". So never
 * open a transaction inside another one: it would wait forever.
 */
export const createDb = (pathToDbFile: string) => {
   const database = drizzle('file:' + pathToDbFile, { relations });
   const transaction = database.transaction.bind(database);
   let last: Promise<unknown> = Promise.resolve();

   database.transaction = (run, config) => {
      const result = last.then(() => transaction(run, config));

      last = result.catch(() => {});
      return result;
   };

   return database;
};

export type Db = ReturnType<typeof createDb>;

/** A transaction: what every service writes through. */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Resolved from the built dist/ next to it. */
const migrationsFolder = resolve(import.meta.dirname, '../drizzle');

/** Whether the file is from before orders became channel-independent. */
export async function isOldDb(database: Db): Promise<boolean> {
   const { rows } = await database.$client.execute(
      "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'recipients'",
   );

   return rows.length > 0;
}

/** Creates the tables in an empty file, or brings them up to date. */
export async function migrateDb(database: Db): Promise<void> {
   if (await isOldDb(database)) {
      throw new Error(
         'This database has the old structure. Convert it into a new file (see "Moving to the new database" in docs/architecture/orders.md) or set DB_FILE_PATH to a file that does not exist yet.',
      );
   }

   await migrate(database, { migrationsFolder });
}

let instance: Db | null = null;
export let filePath: string | null;

export const initDb = (pathToDbFile: string) => {
   if (instance) {
      return instance;
   }

   instance = createDb(pathToDbFile);
   filePath = pathToDbFile;

   return instance;
};

// Hack to prevent exported db to be possible null
// The target is never read: every access goes to `instance` through get().
// oxlint-disable-next-line typescript/no-unsafe-type-assertion
export const db = new Proxy({} as Db, {
   get(_, property, receiver) {
      if (!instance) {
         throw new Error('Database is not initialized.');
      }

      // A Proxy forwards any key, so there is no typed property to read.
      // oxlint-disable-next-line quality/no-reflect-get
      const value: unknown = Reflect.get(instance, property, receiver);

      if (typeof value === 'function') {
         const bound: unknown = value.bind(instance);
         return bound;
      }

      return value;
   },
});

export * from './schemas';
