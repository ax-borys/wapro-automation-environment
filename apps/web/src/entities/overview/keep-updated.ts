import { toSeconds } from '@wae/lib';

const UPDATE_EVERY_MS = toSeconds('5m') * 1000;
/** A tab that was hidden for longer than this has old numbers. */
const AWAY_MS = toSeconds('1m') * 1000;

/**
 * Updates now, every 5 minutes, and when staff come back to the browser tab.
 * Not while it's hidden. Gives a function that stops it.
 */
export function keepUpdated(update: () => Promise<void>): () => void {
   let timer: ReturnType<typeof setTimeout> | undefined;
   let hiddenAt = document.hidden ? Date.now() : null;
   let isMissed = false;

   const run = () => {
      clearTimeout(timer);
      isMissed = false;
      timer = setTimeout(() => {
         if (document.hidden) {
            isMissed = true;
         } else {
            run();
         }
      }, UPDATE_EVERY_MS);
      void update();
   };

   const onVisibilityChange = () => {
      if (document.hidden) {
         hiddenAt = Date.now();
         return;
      }

      if (isMissed || (hiddenAt !== null && Date.now() - hiddenAt > AWAY_MS)) {
         run();
      }

      hiddenAt = null;
   };

   document.addEventListener('visibilitychange', onVisibilityChange);
   run();

   return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
   };
}
