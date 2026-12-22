import { defineConfig, mergeConfig } from 'vitest/config';
import type { ViteUserConfig } from 'vitest/config';
import rootConfig from '../../vitest.config.ts';

const config: ViteUserConfig = mergeConfig(
   rootConfig,
   defineConfig({
      test: {
         setupFiles: ['./src/test/setup.ts'],
         projects: [],
         env: { WAPRO_MOCKING_SERVICE_MODE: 'true' },
      },
   }),
);

delete config.test?.projects;

export default config;
