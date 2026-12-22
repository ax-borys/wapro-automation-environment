import { defineConfig } from 'tsdown';

export default defineConfig({
   entry: {
      index: 'src/index.ts',
      // Only the tables, without the SQLite client: safe in the browser.
      'schemas/index': 'src/schemas/index.ts',
   },
   format: ['esm'],
   dts: false,
   clean: false,
});
