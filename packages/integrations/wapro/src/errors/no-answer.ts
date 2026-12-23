import * as v from 'valibot';
import type { WaproError } from './index';
import { errorOccured } from './index';

/** What the driver calls a WAPRO that can't be reached, or stops answering. */
const NO_ANSWER_CODES: ReadonlySet<string> = new Set([
   'ESOCKET',
   'ETIMEOUT',
   'ECONNCLOSED',
   'ECONNRESET',
   'ECONNREFUSED',
   'ENOTOPEN',
   'ENOCONN',
   // Undoing a transaction that was lost while WAPRO was saving it.
   'ENOTBEGUN',
]);

const failedSchema = v.object({
   /** The connection pool's own timeout has only a name. */
   name: v.optional(v.unknown()),
   code: v.optional(v.unknown()),
   cause: v.optional(v.unknown()),
   originalError: v.optional(v.unknown()),
});

/** The driver's error may come inside Drizzle's or the transaction's. */
function isNoAnswer(error: unknown, depth = 0): boolean {
   const failed = v.safeParse(failedSchema, error);

   if (!failed.success || depth > 3) {
      return false;
   }

   const { name, code, cause, originalError } = failed.output;

   return (
      name === 'TimeoutError' ||
      (typeof code === 'string' && NO_ANSWER_CODES.has(code)) ||
      isNoAnswer(cause, depth + 1) ||
      isNoAnswer(originalError, depth + 1)
   );
}

/** The error for staff when WAPRO didn't answer; null = it's another problem. */
export const describeNoAnswer = (error: unknown): WaproError | null =>
   isNoAnswer(error)
      ? errorOccured(
           'UPSTREAM_TIMEOUT',
           "WAPRO isn't answering. Check that its server is running, then try again.",
           error instanceof Error ? error : undefined,
        )
      : null;
