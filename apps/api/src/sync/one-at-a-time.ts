const last = new Map<string, Promise<unknown>>();

/**
 * Runs a channel's pulls and pushes one after another. A push during a pull
 * would be undone: the pull read the old status, and saves it after the push.
 */
export function oneAtATime<T>(
   channelId: string,
   work: () => Promise<T>,
): Promise<T> {
   const run = (last.get(channelId) ?? Promise.resolve()).then(
      () => work(),
      // Whoever started the last one handles its problem.
      () => work(),
   );

   last.set(channelId, run);

   return run;
}
