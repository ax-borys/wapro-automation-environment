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
      eqeqeq: 'off', // 1
      'import/consistent-type-specifier-style': 'off', // 34
      'import/no-namespace': 'off', // 111
      'no-console': 'off', // 38
      'no-promise-executor-return': 'off', // 3
      'no-unused-expressions': 'off', // 1
      'no-unused-vars': 'off', // 151
      'no-useless-assignment': 'off', // 1
      'object-shorthand': 'off', // 2
      'prefer-const': 'off', // 1
      'quality/no-chained-type-assertions': 'off', // 9
      'quality/no-known-value-widening': 'off', // 7
      'quality/no-object-parameters': 'off', // 1
      'quality/no-reflect-get': 'off', // 3
      'quality/no-unknown-returns': 'off', // 2
      'quality/no-unsafe-dictionary-type': 'off', // 12
      'react-hooks/exhaustive-deps': 'off', // 7
      'react-hooks/rules-of-hooks': 'off', // 2
      'react/button-has-type': 'off', // 1
      'react/purity': 'off', // 2
      'typescript/array-type': 'off', // 189
      'typescript/await-thenable': 'off', // 1
      'typescript/consistent-type-imports': 'off', // 185
      'typescript/no-array-delete': 'off', // 1
      'typescript/no-duplicate-type-constituents': 'off', // 1
      'typescript/no-explicit-any': 'off', // 17
      'typescript/no-floating-promises': 'off', // 4
      'typescript/no-import-type-side-effects': 'off', // 4
      'typescript/no-misused-promises': 'off', // 18
      'typescript/no-non-null-assertion': 'off', // 7
      'typescript/no-unnecessary-type-assertion': 'off', // 13
      'typescript/no-unsafe-argument': 'off', // 4
      'typescript/no-unsafe-assignment': 'off', // 10
      'typescript/no-unsafe-call': 'off', // 5
      'typescript/no-unsafe-member-access': 'off', // 11
      'typescript/no-unsafe-return': 'off', // 8
      'typescript/no-unsafe-type-assertion': 'off', // 51
      'typescript/only-throw-error': 'off', // 16
      'typescript/require-array-sort-compare': 'off', // 1
      'typescript/use-unknown-in-catch-callback-variable': 'off', // 4
      'unicorn/catch-error-name': 'off', // 6
      'unicorn/consistent-function-scoping': 'off', // 6
      'unicorn/numeric-separators-style': 'off', // 15
      'unicorn/prefer-array-index-of': 'off', // 1
      'unicorn/prefer-array-some': 'off', // 2
      'unicorn/prefer-at': 'off', // 1
      'unicorn/prefer-import-meta-properties': 'off', // 6
      'unicorn/prefer-node-protocol': 'off', // 6
      'unicorn/prefer-number-properties': 'off', // 6
      'unicorn/prefer-set-has': 'off', // 1
      'unicorn/prefer-structured-clone': 'off', // 2
      'unicorn/text-encoding-identifier-case': 'off', // 3
   },
   overrides: [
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
