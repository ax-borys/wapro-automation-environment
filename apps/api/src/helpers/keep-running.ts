/**
 * Runs the work now, and again `pauseMs` after each run ends, for as long as
 * the API runs. A failed run is only logged: the next one is as usual.
 */
export async function keepRunning(
   name: string,
   work: () => Promise<void>,
   pauseMs: number,
): Promise<never> {
   for (;;) {
      await work().catch((error: unknown) => {
         console.error(`${name} failed:`, error);
      });
      await new Promise((resolve) => {
         setTimeout(resolve, pauseMs);
      });
   }
}
