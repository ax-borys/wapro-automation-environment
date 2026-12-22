/**
 * Names of a package's exported services that take input but don't export its
 * validation schema as `<service>InputSchema`. Services that only take a
 * transaction have nothing to validate.
 */
export const servicesWithoutSchema = <T extends object>(
   exports: T,
): Array<string> => {
   const entries: Array<[string, unknown]> = Object.entries(exports);

   return entries.flatMap(([name, value]) =>
      typeof value === 'function' &&
      value.length > 1 &&
      !(`${name}InputSchema` in exports)
         ? [name]
         : [],
   );
};
