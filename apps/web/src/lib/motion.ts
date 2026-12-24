/** Numbers by name, e.g. the height of each column. */
export type Values = Record<string, number>;

/** The numbers as they are on screen, also in the middle of a motion. */
export type Shown = Map<string, number>;

export type Motion = {
   from: Values;
   to: Values;
   duration: number;
   /** The values in between are whole numbers, as real ones are. */
   isWhole: boolean;
};

const SHORTEST_MS = 200;
/** What a change of everything, e.g. from zero, takes on top. */
const EXTRA_MS = 400;

/** The larger the change, the longer it takes. 0 = nothing changed. */
export const durationOf = (from: number, to: number): number =>
   from === to
      ? 0
      : SHORTEST_MS + (EXTRA_MS * Math.abs(to - from)) /
           Math.max(Math.abs(from), Math.abs(to));

/** The curve's time at a point t of the way along it. */
const timeAt = (t: number) =>
   3 * 0.23 * t * (1 - t) ** 2 + 3 * 0.32 * t ** 2 * (1 - t) + t ** 3;

/**
 * How far a motion is after a share of its time: the CSS curve
 * cubic-bezier(0.23, 1, 0.32, 1).
 */
export function easeOut(time: number): number {
   let [low, high] = [0, 1];

   // Halving 20 times is far more exact than a pixel.
   for (let i = 0; i < 20; i += 1) {
      const middle = (low + high) / 2;

      if (timeAt(middle) < time) {
         low = middle;
      } else {
         high = middle;
      }
   }

   return 1 - (1 - low) ** 3;
}

/**
 * From what's on screen to the new values. They move as one, for as long as the
 * largest change takes. `startOf` says where a value that isn't on screen yet
 * starts, by default at itself. While nothing is on screen, nothing moves.
 */
export function motionTo(
   to: Values,
   shown: Shown,
   {
      startOf,
      isWhole = false,
   }: { startOf?: (name: string) => number; isWhole?: boolean } = {},
): Motion {
   const from = Object.fromEntries(
      Object.entries(to).map(([name, value]) => [
         name,
         shown.get(name) ?? (shown.size ? startOf?.(name) : null) ?? value,
      ]),
   );
   const durations = Object.entries(to).map(([name, value]) =>
      durationOf(from[name], value),
   );

   return { from, to, duration: Math.max(0, ...durations), isWhole };
}

/** The values after a share of the motion's time. The last ones are exact. */
export function valuesAt(
   { from, to, isWhole }: Motion,
   time: number,
): Values {
   if (time <= 0) {
      return from;
   }

   if (time >= 1) {
      return to;
   }

   const progress = easeOut(time);

   return Object.fromEntries(
      Object.entries(to).map(([name, value]) => {
         const between = from[name] + (value - from[name]) * progress;

         return [name, isWhole ? Math.round(between) : between];
      }),
   );
}
