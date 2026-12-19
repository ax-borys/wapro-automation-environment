/** "9:41" left until `iso`, or null once it has passed. */
export function timeLeft(iso: string | null, now: number): string | null {
   if (!iso) {
      return null;
   }

   const seconds = Math.floor((new Date(iso).getTime() - now) / 1000);

   if (seconds <= 0) {
      return null;
   }

   const minutes = Math.floor(seconds / 60);

   return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}
