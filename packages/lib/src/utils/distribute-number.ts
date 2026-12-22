/** Splits a total into whole parts that differ by at most one. */
export function distributeNumber(total: number, parts: number): Array<number> {
   const base = Math.floor(total / parts);

   const remainder = total % parts;

   const result = [0];

   for (let i = 0; i < parts; i++) {
      result[i] = base + (i < remainder ? 1 : 0);
   }

   return result;
}
