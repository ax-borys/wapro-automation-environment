import { defineConfig } from 'tsdown';

export default defineConfig({
   entry: ['src/index.ts', 'src/convert-old-db.ts'],
   format: ['esm'],
   dts: false,
   clean: false,
});
