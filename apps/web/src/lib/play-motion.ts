import type { Motion, Values } from './motion';
import { valuesAt } from './motion';
import { prefersReducedMotion } from './prefers-reduced-motion';

/**
 * The most a motion goes on in one frame: a little more than a frame of a 30 Hz
 * screen takes.
 */
const LONGEST_STEP_MS = 40;

/**
 * Draws a motion frame by frame, the first one at once. Draws only the end when
 * nothing changed, staff want no motion or the tab is hidden, and as soon as it
 * gets hidden. A late frame, e.g. while the browser still renders the answer,
 * delays the motion instead of skipping a part of it. Gives a function that stops it where it is.
 */
export function playMotion(
   motion: Motion,
   draw: (values: Values) => void,
): () => void {
   if (!motion.duration || document.hidden || prefersReducedMotion()) {
      draw(motion.to);

      return () => {};
   }

   // Motions that start together get the same frames, so they stay in step.
   let drawnAt: number | null = null;
   let played = 0;
   let frame = 0;

   const stop = () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', end);
   };
   // Browsers draw no frames in a hidden tab.
   const end = () => {
      stop();
      draw(motion.to);
   };
   const drawFrame = (now: number) => {
      played += Math.min(now - (drawnAt ?? now), LONGEST_STEP_MS);
      drawnAt = now;

      const time = played / motion.duration;

      if (time >= 1) {
         end();
         return;
      }

      draw(valuesAt(motion, time));
      frame = requestAnimationFrame(drawFrame);
   };

   document.addEventListener('visibilitychange', end);
   draw(motion.from);
   frame = requestAnimationFrame(drawFrame);

   return stop;
}
