import 'dotenv/config';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { createDb, isOldDb, migrateDb } from '@wae/db';
import { requiredEnv, runtimeError } from '@wae/lib';
import { convertOldDb } from './old-db/convert-old-db';
import { findOnlySeller } from './old-db/find-only-seller';

// See "Moving to the new database" in docs/architecture/orders.md.
const [oldFile, newFile] = process.argv.slice(2).map((f) => path.resolve(f));

if (!oldFile || !newFile) {
   throw runtimeError('Usage: convert-old-db <old file> <new file>');
}

if (!existsSync(oldFile)) {
   throw runtimeError(`There is no file ${oldFile}`);
}

if (existsSync(newFile)) {
   throw runtimeError(`${newFile} already exists. Give the name of a new file.`);
}

const seller = findOnlySeller(
   readFileSync(requiredEnv('ALLEGRO_STORE_PATH'), 'utf8'),
);
const oldDb = createDb(oldFile);

if (!(await isOldDb(oldDb))) {
   throw runtimeError(`${oldFile} doesn't have the old structure.`);
}

const newDb = createDb(newFile);

try {
   await migrateDb(newDb);

   const { copied, pendingInvoices } = await newDb.transaction((tx) =>
      convertOldDb(oldDb, tx, seller),
   );

   console.log(`Copied to ${newFile}:`, copied);

   if (pendingInvoices.length) {
      console.log(
         'These pending orders needed an invoice. Check it after the first sync, in case staff had chosen it:',
         pendingInvoices,
      );
   }
} catch (error) {
   // Never leave half a database that looks usable.
   rmSync(newFile, { force: true });
   throw error;
} finally {
   oldDb.$client.close();
   newDb.$client.close();
}
