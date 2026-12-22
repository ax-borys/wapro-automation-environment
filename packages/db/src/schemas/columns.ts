import { int, text } from 'drizzle-orm/sqlite-core';

/**
 * Primary key. No default on purpose: every insert brings its own id, made
 * with newId() from @wae/lib by whoever creates the row.
 */
export const id = () => text().primaryKey().notNull();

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
