import * as v from 'valibot';

/** A row id: UUIDv7, made by the app. */
export const idSchema = v.pipe(v.string(), v.uuid());
