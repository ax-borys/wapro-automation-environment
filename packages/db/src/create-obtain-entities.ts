import { newId } from '@wae/lib';
import type { Tx } from './index';
import type { InferInsertModel, SQL } from 'drizzle-orm';
import { and, or } from 'drizzle-orm';
import type { SQLiteTable, TableConfig } from 'drizzle-orm/sqlite-core';
import * as v from 'valibot';

type Table = SQLiteTable<TableConfig>;
type Entity<S extends v.GenericSchema<unknown, unknown>> = v.InferOutput<S>;
type Input<S extends v.GenericSchema<unknown, unknown>> = v.InferOutput<S>;

export function createObtainEntities<
   T extends Table,
   TSchema extends v.GenericSchema<unknown, unknown>,
   TReturnSchema extends v.GenericSchema<unknown, unknown>,
>({
   table,
   compare,
   transform,
   equal,
   schema,
   returnSchema,
}: {
   table: T;
   equal: (table: T, value: Input<TSchema>) => Array<SQL> | SQL | undefined;
   compare: (
      input1: Input<TSchema> | Entity<TReturnSchema>,
      input2: Input<TSchema> | Entity<TReturnSchema>,
   ) => boolean;
   schema: TSchema;
   returnSchema: TReturnSchema;
   transform?: (
      entity: Entity<TReturnSchema>,
      entityInput: Input<TSchema>,
   ) => Entity<TReturnSchema>;
}): (
   tx: Tx,
   input: Array<Input<TSchema>>,
) => Promise<Array<v.InferOutput<TReturnSchema>>> {
   return async (tx, input) => {
      const condition = or(
         ...input.map((row) => {
            const equation = equal(table, row);

            if (equation instanceof Array) {
               return and(...equation);
            }

            return and(equation);
         }),
      );

      const existingEntities: Array<Entity<TReturnSchema>> = await tx
         .select()
         .from(table)
         .where(condition);

      const nonExistingEntitiesInput = input.filter((entityInput) => {
         const existingEntity = existingEntities.find((entity) =>
            compare(entityInput, entity),
         );

         return !existingEntity;
      });

      const uniqueNonExistingEntitiesInput = nonExistingEntitiesInput.filter(
         (entityInput, i, arr) => {
            const existingEntity = arr
               .slice(0, i)
               .find((entityInput2) => compare(entityInput, entityInput2));

            return !existingEntity;
         },
      );

      const createdEntities: Array<Entity<TReturnSchema>> =
         uniqueNonExistingEntitiesInput.length
            ? // Drizzle can't type insert/returning for a generic table; the
              // input and output match the table T by construction.
              // oxlint-disable-next-line typescript/no-unsafe-type-assertion
              ((await tx
                 .insert(table)
                 .values(
                    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
                    uniqueNonExistingEntitiesInput.map((row) =>
                       Object.assign({ id: newId() }, row),
                    ) as InferInsertModel<T>,
                 )
                 .returning()) as Array<Entity<TReturnSchema>>)
            : [];

      const mappedEntities = input.map((entityInput) => {
         const entity = [...createdEntities, ...existingEntities].find(
            (entity) => compare(entity, entityInput),
         );

         if (!entity) {
            throw new Error('Failed to obtain entity.');
         }

         return typeof transform === 'function'
            ? transform(entity, entityInput)
            : entity;
      });

      const validatedEntities = returnSchema
         ? v.parse(v.array(returnSchema), mappedEntities)
         : mappedEntities;

      return validatedEntities;
   };
}
