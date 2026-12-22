import type { Hook } from '@hono/valibot-validator';
import { vValidator } from '@hono/valibot-validator';
import { ValidationError } from '@wae/error';
import type { Env, ValidationTargets } from 'hono';
import type { GenericSchema, GenericSchemaAsync } from 'valibot';
import { ValiError } from 'valibot';

function valibotHook<
   T extends GenericSchema | GenericSchemaAsync,
   Target extends keyof ValidationTargets = 'json',
>(): Hook<T, Env, string, Target, void> {
   return (result) => {
      if (!result.success) {
         throw new ValidationError(
            'Validation failed.',
            new ValiError(result.issues),
            {
               issues: result.issues,
            },
         );
      }
   };
}

export const valibotJsonMiddleware = <
   T extends GenericSchema | GenericSchemaAsync,
>(
   schema: T,
) => vValidator('json', schema, valibotHook<T>());

/** Validates route params (e.g. `:name`); throws ValidationError like the JSON one. */
export const valibotParamMiddleware = <
   T extends GenericSchema | GenericSchemaAsync,
>(
   schema: T,
) => vValidator('param', schema, valibotHook<T, 'param'>());

/** Validates the query string. */
export const valibotQueryMiddleware = <
   T extends GenericSchema | GenericSchemaAsync,
>(
   schema: T,
) => vValidator('query', schema, valibotHook<T, 'query'>());

export { valibotHook };
