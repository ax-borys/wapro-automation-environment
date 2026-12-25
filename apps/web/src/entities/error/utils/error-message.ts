import * as v from 'valibot';

/** An input the API rejected. Its own message is generic: "Validation failed." */
const rejectedInputSchema = v.object({
   code: v.literal('VALIDATION'),
   source: v.literal('app'),
   details: v.object({
      issues: v.array(v.object({ message: v.string() })),
   }),
});

const withMessageSchema = v.object({ message: v.string() });

/**
 * The message to show for an error. When the API rejected an input, the first
 * problem says what to write (e.g. which characters a name may use), so its text
 * wins. Allegro and WAPRO may list problems too, but in technical words.
 */
export function errorMessage(error: unknown, fallback: string): string {
   const rejected = v.safeParse(rejectedInputSchema, error);
   const problem = rejected.success
      ? rejected.output.details.issues[0]?.message
      : undefined;
   const parsed = v.safeParse(withMessageSchema, error);

   return problem || (parsed.success && parsed.output.message) || fallback;
}
