/** The local day as YYYY-MM-DD; toISOString() would give the UTC one. */
export function toIsoDate(date: Date): string {
   const month = String(date.getMonth() + 1).padStart(2, '0');
   const day = String(date.getDate()).padStart(2, '0');

   return `${date.getFullYear()}-${month}-${day}`;
}
