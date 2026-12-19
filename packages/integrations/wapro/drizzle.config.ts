import dotenv from 'dotenv';
import path from 'node:path';

const __filename = import.meta.filename;
const __dirname = import.meta.dirname;

const envPath = path.resolve(__dirname, '../../../.env');

dotenv.config({
   path: envPath,
   quiet: true,
});
import { defineConfig } from 'drizzle-kit';

const url = process.env.DATABASE_URL;
if (!url) {
   throw new Error('DATABASE_URL is not provided.');
}

export default defineConfig({
   out: './drizzle',
   schema: './src/db/index.ts',
   dialect: 'mssql',
   dbCredentials: {
      url,
   },
});
