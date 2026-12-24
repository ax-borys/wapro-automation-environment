import cloudflare from '@cloudflare/oxlint-config';
import { defineConfig } from 'oxlint';

const domainPackages = [
   'analytics',
   'order',
   'offer',
   'product',
   'channel',
   'receipt',
   'invoice',
];

/** Matches the packages by name, with everything they export from subpaths. */
const packageImports = (names: Array<string>) =>
   names.flatMap((name) => [`@wae/${name}`, `@wae/${name}/**`]);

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
      // The package boundaries of CLAUDE.md. Only one of these may match a file:
      // a later override replaces the rule instead of adding to it.
      {
         files: [`packages/{${domainPackages.join(',')}}/**`],
         rules: {
            'no-restricted-imports': [
               'error',
               {
                  patterns: [
                     {
                        group: packageImports(domainPackages),
                        message:
                           "Domain packages don't import each other. Move a shared pure rule to @wae/kernel, or let apps/api pass the data in.",
                     },
                     {
                        group: packageImports(['allegro']),
                        message:
                           "The core doesn't know any sales channel. Use the adapter contract in @wae/contract.",
                     },
                  ],
               },
            ],
         },
      },
      {
         files: ['packages/integrations/**'],
         rules: {
            'no-restricted-imports': [
               'error',
               {
                  patterns: [
                     {
                        group: packageImports(domainPackages),
                        message:
                           "Integrations don't import domain packages. Share through @wae/contract or @wae/kernel.",
                     },
                  ],
               },
            ],
         },
      },
      {
         files: ['packages/kernel/**'],
         rules: {
            'no-restricted-imports': [
               'error',
               {
                  patterns: [
                     {
                        group: packageImports([
                           ...domainPackages,
                           'db',
                           'allegro',
                           'wapro',
                        ]),
                        message:
                           'The kernel is pure and runs in the web app: no database, domain packages or integrations. Take types from @wae/contract.',
                     },
                  ],
               },
            ],
         },
      },
      {
         files: ['packages/test/**'],
         rules: {
            'no-restricted-imports': [
               'error',
               {
                  patterns: [
                     {
                        group: [
                           '@wae/**',
                           '!@wae/db',
                           '!@wae/db/**',
                           '!@wae/lib',
                        ],
                        message:
                           "Test helpers import only @wae/db and @wae/lib. A package's own fixtures stay in that package.",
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
