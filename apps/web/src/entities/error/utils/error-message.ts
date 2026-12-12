import * as v from 'valibot';

/** The parts of an API error that carry a message for the user. */
const apiErrorMessageSchema = v.object({
   message: v.string(),
   details: v.optional(
      v.object({
         issues: v.optional(v.array(v.object({ message: v.string() }))),
      }),
   ),
});

/**
 * The message to show for an API error. A validation error carries a generic
 * message, so the first issue's (e.g. which characters a name may use) wins.
 */
export function errorMessage(error: unknown, fallback: string): string {
   const parsed = v.safeParse(apiErrorMessageSchema, error);

   if (!parsed.success) {
      return fallback;
   }

   const { message, details } = parsed.output;

   return details?.issues?.[0]?.message || message || fallback;
}
