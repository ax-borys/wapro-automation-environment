import mssql from 'mssql';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-mssql';
import { runtimeError } from '@wae/lib';
import { describeNoAnswer } from '../errors/no-answer';

type DbOptions = {
   server: string;
   /** SQL Server's usual one by default. */
   port?: number;
   user: string;
   password: string;
   database: string;
};

/** While we wait for WAPRO, recording holds up every other change in WAE. */
const CONNECT_MS = 10_000;
const REQUEST_MS = 30_000;

const openDb = (pool: mssql.ConnectionPool) => drizzle({ client: pool });

export type Db = ReturnType<typeof openDb>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

let connection: { pool: mssql.ConnectionPool; db: Db } | null = null;

/** Doesn't connect yet, so that WAE also starts while WAPRO is down. */
export function initDb(options: DbOptions): void {
   if (connection) {
      return;
   }

   const pool = new mssql.ConnectionPool({
      ...options,
      options: {
         encrypt: false,
         trustServerCertificate: true,
      },
      requestTimeout: REQUEST_MS,
      connectionTimeout: CONNECT_MS,
      pool: { acquireTimeoutMillis: CONNECT_MS },
   });

   // Without a listener a lost connection would end the whole process. Whoever
   // was using the connection gets the error too.
   pool.on('error', (error: unknown) => {
      console.error('The connection to WAPRO failed:', error);
   });

   connection = { pool, db: openDb(pool) };
}

export async function closeConnection(): Promise<void> {
   await connection?.pool.close();
}

/**
 * The only way to WAPRO's database. Connects when it's needed, again after
 * every failure, and says so in plain words when WAPRO doesn't answer.
 */
export async function askWapro<T>(work: (db: Db) => Promise<T>): Promise<T> {
   if (!connection) {
      throw runtimeError('Wapro database is not initialized.');
   }

   try {
      await connection.pool.connect();

      return await work(connection.db);
   } catch (error) {
      throw describeNoAnswer(error) ?? error;
   }
}

/**
 * Throws when WAPRO doesn't answer, after CONNECT_MS: the pool tries every
 * connection before it hands it out.
 */
export const checkWapro = (): Promise<void> =>
   askWapro(async (db) => {
      await db.execute(sql`SELECT 1`);
   });
