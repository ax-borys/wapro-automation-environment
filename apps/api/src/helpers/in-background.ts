const running = new Set<Promise<void>>();

/** Does work nobody waits for. A failure is only logged. */
export function inBackground(name: string, work: () => Promise<void>): void {
   const run = work()
      .catch((error: unknown) => {
         console.error(`${name} failed:`, error);
      })
      .finally(() => running.delete(run));

   running.add(run);
}

/** For tests: resolves once nothing runs in the background. */
export async function backgroundDone(): Promise<void> {
   await Promise.all(running);
}
