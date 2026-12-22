/**
 * Object.keys typed as the object's own keys. Only for objects whose type lists
 * all their keys (no extra runtime properties), e.g. parsed or literal objects.
 */
export function objectKeys<T extends object>(obj: T): Array<keyof T> {
   // oxlint-disable-next-line typescript/no-unsafe-type-assertion
   return Object.keys(obj) as Array<keyof T>;
}
