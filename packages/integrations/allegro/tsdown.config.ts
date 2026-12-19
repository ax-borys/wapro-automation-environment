import { defineConfig } from 'tsdown';

export default defineConfig({
   // Built together so both entries share one copy of common modules (e.g. AllegroError).
   entry: { index: 'src/index.ts', 'testing/index': 'src/testing/index.ts' },
   format: ['esm'],
   dts: false,
   clean: false,
   // Test-only; the consuming test runner provides it.
   external: ['@wae/test'],
});
