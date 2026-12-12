import cloudflare from '@cloudflare/oxlint-config';
import { defineConfig } from 'oxlint';

export default defineConfig({
   extends: [cloudflare],
   env: cloudflare.env,
   // .claude/ holds installed agent skills (third-party scripts), not project code.
   ignorePatterns: [...cloudflare.ignorePatterns, '.claude/**'],
});
