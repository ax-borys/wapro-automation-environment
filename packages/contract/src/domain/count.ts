import * as v from 'valibot';

/** A whole number of pieces, at least one. */
export const countSchema = v.pipe(v.number(), v.integer(), v.minValue(1));
