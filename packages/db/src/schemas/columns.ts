import { randomUUIDv7 } from 'node:crypto';
import { int, text } from 'drizzle-orm/sqlite-core';

/**
 * A new row id. UUIDv7, so ids sort by creation time. Call it before inserting
 * when other rows have to point to the new one.
 */
export const newId = (): string => randomUUIDv7();

/** Primary key made by the app, never by the database. */
export const id = () => text().primaryKey().$defaultFn(newId);

export const time = (name: string) => int(name, { mode: 'timestamp_ms' });

export const createdAt = () =>
   time('created_at')
      .notNull()
      .$defaultFn(() => new Date());

export const timestamps = () => ({
   createdAt: createdAt(),
   updatedAt: time('updated_at')
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdateFn(() => new Date()),
});
