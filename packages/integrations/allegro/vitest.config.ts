import { defineConfig, mergeConfig } from 'vitest/config';
import rootConfig from '../../../vitest.config.ts';

const config = mergeConfig(
   rootConfig,
   defineConfig({
      test: {
         setupFiles: ['./src/test/setup.ts'],
         projects: [],
         unstubGlobals: true,
         restoreMocks: true,
         env: { ALLEGRO_MOCKING_SERVICE_MODE: '' },
      },
   }),
);

delete config.test?.projects;

export default config;
