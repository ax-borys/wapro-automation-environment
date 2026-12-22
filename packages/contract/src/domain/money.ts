import * as v from 'valibot';

/** An amount in grosze. */
export const moneySchema = v.pipe(v.number(), v.integer(), v.minValue(0));
