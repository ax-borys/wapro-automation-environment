export const isUnique = (values: ReadonlyArray<unknown>): boolean =>
   new Set(values).size === values.length;
