import path from 'node:path';

import { runtimeError } from '@wae/lib';
import { initDb, migrateDb } from '@wae/db';

if (!process.env.DB_FILE_PATH) {
   throw runtimeError('DB_FILE_PATH is not provided.');
}

// From the folder the API starts in, like ALLEGRO_STORE_PATH: apps/api in
// development, /app in the Docker image. Not from this file's folder, which the
// build bundles into dist.
const dbFilePath = path.resolve(process.env.DB_FILE_PATH);

console.log('Path: ', dbFilePath);

await migrateDb(initDb(dbFilePath));
