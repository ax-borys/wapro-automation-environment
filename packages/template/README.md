# @wae/template

A minimal private workspace package you can copy to start another package. Its only implementation is a console example.

## Requirements

Keep a copy under `packages/*` so the relative TypeScript paths resolve. The template references `@wae/db`, `@wae/contract`, `@wae/error` and `@wae/kernel`. The example uses none of them.

## API

The default export `helloWorld(): void` logs `hello world` each time it runs.

## How to use

```ts
import helloWorld from '@wae/template';

helloWorld();
```

Copy the manifest, TypeScript and tsdown configs, and `src/index.ts` into a new package directory. Rename the package, align dependencies and TypeScript references with the imports you keep, and replace the example with public exports. The build takes `src/index.ts` as its ESM entry and emits declarations under `dist/`.

For a new domain package, add its name to `domainPackages` in [oxlint.config.ts](../../oxlint.config.ts). Keep other domains and sales channel adapters out of its imports. Give services that take input a matching input schema and test the exports with [servicesWithoutSchema](../test/README.md).
