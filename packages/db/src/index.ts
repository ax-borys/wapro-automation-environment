import { resolve } from 'node:path';
import { drizzle } from 'drizzle-orm/libsql';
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

/** The migrations folder; resolved from the built dist/ next to it. */
export const migrationsFolder = resolve(import.meta.dirname, '../drizzle');

/**
 * The whole schema as SQL, written by the build. Tests create their database
 * from it while the schema is being redesigned and has no migration yet.
 */
export const schemaSqlFile = resolve(import.meta.dirname, '../dist/schema.sql');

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
