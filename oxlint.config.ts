import cloudflare from '@cloudflare/oxlint-config';
import { defineConfig } from 'oxlint';

export default defineConfig({
   extends: [cloudflare],
   env: cloudflare.env,
   // .claude/ holds installed agent skills (third-party scripts), not project code.
   ignorePatterns: [...cloudflare.ignorePatterns, '.claude/**'],
   rules: {
      // Migration baseline: rules failing when the preset was adopted, with their
      // finding counts. Each is enabled (with fixes) or explained in its own commit.
      '@nkzw/no-instanceof': 'off', // 2
      '@nkzw/require-use-effect-arguments': 'off', // 2
      curly: 'off', // 106
      'import/no-namespace': 'off', // 111
      'no-console': 'off', // 38
      'no-promise-executor-return': 'off', // 3
      'quality/no-chained-type-assertions': 'off', // 9
      'quality/no-known-value-widening': 'off', // 7
      'quality/no-object-parameters': 'off', // 1
      'quality/no-reflect-get': 'off', // 3
      'quality/no-unknown-returns': 'off', // 2
      'quality/no-unsafe-dictionary-type': 'off', // 12
      'typescript/array-type': 'off', // 189
      'typescript/no-explicit-any': 'off', // 17
      'typescript/no-floating-promises': 'off', // 4
      'typescript/no-misused-promises': 'off', // 18
      'typescript/no-non-null-assertion': 'off', // 7
      'typescript/no-unsafe-argument': 'off', // 4
      'typescript/no-unsafe-assignment': 'off', // 10
      'typescript/no-unsafe-call': 'off', // 5
      'typescript/no-unsafe-member-access': 'off', // 11
      'typescript/no-unsafe-return': 'off', // 8
      'typescript/no-unsafe-type-assertion': 'off', // 51
      'typescript/only-throw-error': 'off', // 16
      'typescript/use-unknown-in-catch-callback-variable': 'off', // 4
      'unicorn/catch-error-name': 'off', // 6
      'unicorn/consistent-function-scoping': 'off', // 6
      'unicorn/numeric-separators-style': 'off', // 15
   },
   overrides: [
      // React's hook rules only apply to the web app; elsewhere `use*` names
      // (e.g. the useTestDb test helper) are plain functions.
      {
         files: ['packages/**', 'apps/api/**', 'apps/wae-cli/**'],
         rules: {
            'react-hooks/rules-of-hooks': 'off',
            'react-hooks/exhaustive-deps': 'off',
         },
      },
      // The preset re-enables these in file overrides; keep the baseline off there too.
      {
         files: ['**/*'],
         rules: {
            'typescript/no-floating-promises': 'off',
            'typescript/only-throw-error': 'off',
         },
      },
   ],
});
