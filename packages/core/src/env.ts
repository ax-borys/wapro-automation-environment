import { runtimeError } from './runtime-errors';

/** A required env var; throws when it is missing or empty. */
export function requiredEnv(name: string): string {
   const value = process.env[name];

   if (!value) {
      throw runtimeError(`${name} is not provided.`);
   }

   return value;
}
