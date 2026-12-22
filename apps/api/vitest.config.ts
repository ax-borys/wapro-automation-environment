import { defineConfig, mergeConfig } from 'vitest/config';
import type { ViteUserConfig } from 'vitest/config';
import rootConfig from '../../vitest.config.ts';

const config: ViteUserConfig = mergeConfig(
   rootConfig,
   defineConfig({
      test: {
         setupFiles: ['./src/test/setup.ts'],
         projects: [],
         unstubGlobals: true,
         restoreMocks: true,
         // Read when route modules are imported; the values are never sent anywhere.
         env: {
            ALLEGRO_MOCKING_SERVICE_MODE: '',
            ALLEGRO_INITIAL_CURSOR_UPDATED_AT_ISO_DATE:
               '2026-01-01T00:00:00.000Z',
            WAPRO_MOCKING_SERVICE_MODE: 'true',
            WAPRO_COMPANY_ID: '1',
            WAPRO_CASH_REGISTER_ID: '1',
            WAPRO_USER_ID: '1',
            WAPRO_COUNTER_PARTY_ID: '1',
            WAPRO_STOCK_ID: '1',
            WAPRO_BANK_ACCOUNT_NUMBER_ID: '1',
         },
      },
   }),
);

delete config.test?.projects;

export default config;
