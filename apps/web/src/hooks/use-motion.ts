import type { RefCallback } from 'react';
import { useEffectEvent, useLayoutEffect, useRef } from 'react';
import type { Shown, Values } from '@/lib/motion';
import { motionTo } from '@/lib/motion';
import { playMotion } from '@/lib/play-motion';

type Move = {
   to: Values;
   /** What's on screen. Another object = other data, which doesn't move. */
   shown: Shown;
   /** Where a value that isn't on screen yet starts. By default at itself. */
   startOf?: (name: string) => number;
   isWhole?: boolean;
};

/**
 * Moves what's on screen to new values. Render the last state as usual: `draw`
 * puts the values in between into the DOM, so React renders no frames.
 */
export function useMotion(
   { to, shown, startOf, isWhole }: Move,
   draw: (values: Values) => void,
): void {
   const names = useRef<Array<string>>([]);
   const drawLatest = useEffectEvent(draw);
   const play = useEffectEvent(() => {
      const motion = motionTo(to, shown, { startOf, isWhole });

      // What's gone from the screen starts anew if it comes back.
      names.current.forEach((name) => name in to || shown.delete(name));
      names.current = Object.keys(to);

      return playMotion(motion, (values) => {
         Object.entries(values).forEach(([name, value]) =>
            shown.set(name, value),
         );
         drawLatest(values);
      });
   });
   const target = JSON.stringify(to);

   // Before the browser paints: React has just put the last state there.
   useLayoutEffect(() => play(), [target, shown]);
}

/**
 * The same for something with a part for each value, e.g. the columns of a
 * chart. Gives the ref of the part that a name stands for.
 */
export function useMovingParts(
   move: Move,
   drawPart: (part: HTMLElement, value: number) => void,
): (name: string) => RefCallback<HTMLElement> {
   const parts = useRef(new Map<string, HTMLElement>());

   useMotion(move, (values) =>
      Object.entries(values).forEach(([name, value]) => {
         const part = parts.current.get(name);

         if (part) {
            drawPart(part, value);
         }
      }),
   );

   return (name) => (part) => {
      if (part) {
         parts.current.set(name, part);
      }

      return () => {
         parts.current.delete(name);
      };
   };
}
