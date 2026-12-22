const UNITS_BY_SIZE = [
   ['d', 24 * 60 * 60],
   ['h', 60 * 60],
   ['m', 60],
   ['s', 1],
] as const;

const SECONDS_PER_UNIT = new Map<string, number>(UNITS_BY_SIZE);

const DURATION = /^(\d+)([smhd])$/;

/** A whole number of seconds, minutes, hours or days: '30s', '1h', '3d'. */
export type Duration = `${number}${'s' | 'm' | 'h' | 'd'}`;

/** Whether `value` is a duration that toSeconds() accepts, e.g. staff input. */
export function isDuration(value: string): value is Duration {
   return DURATION.test(value);
}

/** Converts a duration such as '1d' into seconds: '1m' → 60, '1h' → 3600. */
export function toSeconds(duration: Duration): number {
   const [, amount = '', unit = ''] = DURATION.exec(duration) ?? [];
   const secondsPerUnit = SECONDS_PER_UNIT.get(unit);

   if (secondsPerUnit === undefined) {
      throw new RangeError(
         `Duration must be a whole number and s, m, h or d, got '${duration}'.`,
      );
   }

   return Number(amount) * secondsPerUnit;
}

/** The shortest duration for a number of seconds: 3600 → '1h', 90 → '90s'. */
export function toDuration(seconds: number): Duration {
   for (const [unit, size] of UNITS_BY_SIZE) {
      if (seconds >= size && seconds % size === 0) {
         return `${seconds / size}${unit}`;
      }
   }

   return `${seconds}s`;
}
