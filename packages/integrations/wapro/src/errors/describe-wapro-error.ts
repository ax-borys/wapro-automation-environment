import * as v from 'valibot';

/** SQL Server's own messages, as the mssql driver nests them. */
const precedingErrorsSchema = v.object({
   precedingErrors: v.pipe(
      v.array(
         v.object({
            originalError: v.object({
               info: v.object({ message: v.nullable(v.string()) }),
            }),
         }),
      ),
      v.nonEmpty(),
   ),
});

/** The driver's error may come inside Drizzle's or the transaction's. */
const wrapperSchema = v.object({
   cause: v.optional(v.unknown()),
   originalError: v.optional(v.unknown()),
});

/** What WAPRO refused, or null when the error isn't WAPRO's. */
export function describeWaproError(error: unknown, depth = 0): string | null {
   const refused = v.safeParse(precedingErrorsSchema, error);

   if (refused.success) {
      return refused.output.precedingErrors
         .map((e) => e.originalError.info.message ?? 'No message')
         .join(' <--- ')
         // WAPRO's line break.
         .replaceAll('|', ' ');
   }

   const wrapper = v.safeParse(wrapperSchema, error);

   if (!wrapper.success || depth === 3) {
      return null;
   }

   return (
      describeWaproError(wrapper.output.cause, depth + 1) ??
      describeWaproError(wrapper.output.originalError, depth + 1)
   );
}
