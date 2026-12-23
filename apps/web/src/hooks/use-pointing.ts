import { useEffect, useRef, useState } from 'react';

/** Long enough to cross something without choosing it. */
const DELAY_MS = 80;

export type Pointing<Id extends string> = {
   /** What was pointed at last. */
   id: Id;
   point: (id: Id) => void;
   /** The mouse handlers of the element that stands for `id`. */
   on: (id: Id) => {
      onPointerEnter: () => void;
      onPointerLeave: () => void;
   };
   reset: () => void;
};

/** Pointing at one element to change another. */
export function usePointing<Id extends string>(initial: Id): Pointing<Id> {
   const [id, setId] = useState(initial);
   const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

   useEffect(() => () => clearTimeout(timer.current), []);

   const stop = () => clearTimeout(timer.current);
   const point = (next: Id) => {
      stop();
      timer.current = setTimeout(() => setId(next), DELAY_MS);
   };

   return {
      id,
      point,
      on: (next) => ({
         onPointerEnter: () => point(next),
         onPointerLeave: stop,
      }),
      reset: () => {
         stop();
         setId(initial);
      },
   };
}
