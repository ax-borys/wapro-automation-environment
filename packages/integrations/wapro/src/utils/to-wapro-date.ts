export function toWaproDate(date = new Date()) {
   const sqlEpoch = Date.UTC(1900, 0, 1);

   const dateOnlyUtc = Date.UTC(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
   );

   const daysSinceSqlEpoch = (dateOnlyUtc - sqlEpoch) / 86_400_000;
   return Math.round(daysSinceSqlEpoch) + 36_163;
}
