import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb } from './index';

describe('transactions', () => {
   const dir = mkdtempSync(join(tmpdir(), 'wae-db-'));
   const db = createDb(join(dir, 'queue.db'));

   beforeAll(async () => {
      await db.run(sql`CREATE TABLE log (entry TEXT NOT NULL)`);
   });
   afterAll(() => {
      db.$client.close();
      rmSync(dir, { recursive: true, force: true });
   });

   const write = (entry: string, waitMs = 0) =>
      db.transaction(async (tx) => {
         await tx.run(sql`INSERT INTO log VALUES (${entry})`);
         await new Promise((resolve) => {
            setTimeout(resolve, waitMs);
         });
      });

   it('wait for each other, also after one failed', async () => {
      const results = await Promise.allSettled([
         write('slow', 50),
         db.transaction(() => Promise.reject(new Error('Fails'))),
         write('fast'),
      ]);

      expect(results.map((r) => r.status)).toEqual([
         'fulfilled',
         'rejected',
         'fulfilled',
      ]);
      expect(await db.all(sql`SELECT entry FROM log`)).toEqual([
         { entry: 'slow' },
         { entry: 'fast' },
      ]);
   });
});
