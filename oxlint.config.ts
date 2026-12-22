import cloudflare from '@cloudflare/oxlint-config';
import { defineConfig } from 'oxlint';

export default defineConfig({
   extends: [cloudflare],
   env: cloudflare.env,
   // .claude/ holds installed agent skills (third-party scripts), not project code.
   ignorePatterns: [...cloudflare.ignorePatterns, '.claude/**'],
   rules: {
      // React event handlers may be async; each one catches its own errors.
      'typescript/no-misused-promises': [
         'error',
         { checksVoidReturn: { attributes: false } },
      ],
      // Kept off on purpose:
      // - instanceof is how we tell error classes apart (AppError, AllegroError,
      //   ApiError) and narrow DOM event targets.
      '@nkzw/no-instanceof': 'off',
      // - AppDialog's latest-ref effects run after every render by design.
      '@nkzw/require-use-effect-arguments': 'off',
      // - `import * as v from 'valibot'` is valibot's documented style; named
      //   imports would shadow names like `string`, `number` and `parse`.
      'import/no-namespace': 'off',
      // - The CLI prints to the console, and the API logs at startup.
      'no-console': 'off',
   },
   overrides: [
      // The web app's layers: widgets → features → ui. Widgets don't share
      // code with each other; what they share belongs in a lower layer.
      {
         files: ['apps/web/src/components/{widgets,features}/**'],
         rules: {
            'no-restricted-imports': [
               'error',
               {
                  patterns: [
                     {
                        group: ['@/components/widgets/*'],
                        message:
                           'Move what is shared to components/ui or components/features.',
                     },
                  ],
               },
            ],
         },
      },
      {
         files: ['apps/web/src/components/ui/**'],
         rules: {
            'no-restricted-imports': [
               'error',
               {
                  patterns: [
                     {
                        group: ['@/components/{widgets,features}/*'],
                        message: 'Take it through a prop instead.',
                     },
                  ],
               },
            ],
         },
      },
      // React's hook rules only apply to the web app; elsewhere `use*` names
      // (e.g. the useTestDb test helper) are plain functions.
      {
         files: ['packages/**', 'apps/api/**'],
         rules: {
            'react-hooks/rules-of-hooks': 'off',
            'react-hooks/exhaustive-deps': 'off',
         },
      },
   ],
});
